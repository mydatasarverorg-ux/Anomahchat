package com.mahimuhtasim.anomahchat;

import android.app.Activity;
import android.content.Context;
import android.net.wifi.WifiManager;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.io.BufferedReader;
import java.io.BufferedWriter;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Enumeration;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Native TCP + UDP LAN multiplayer bridge for Anomah Royale.
 * Enables zero-internet local Wi-Fi / Mobile Hotspot multiplayer directly inside Android WebView
 * without browser Mixed-Content restrictions or cloud database usage.
 */
public class LanMultiplayerBridge {
    private static final int DISCOVERY_PORT = 28490;
    private static final int GAME_PORT_START = 28491;
    private static final int GAME_PORT_END = 28499;

    private final Activity activity;
    private final WebView webView;
    private final ExecutorService sendExecutor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean hostRunning = new AtomicBoolean(false);
    private final AtomicBoolean clientRunning = new AtomicBoolean(false);
    private final AtomicInteger nextClientSeq = new AtomicInteger(1);

    private ServerSocket serverSocket = null;
    private DatagramSocket discoveryResponderSocket = null;
    private volatile int activeHostPort = GAME_PORT_START;
    private volatile String hostRoomSummaryJson = "{}";
    private final Map<String, ClientSession> hostClients = new ConcurrentHashMap<>();

    private Socket clientSocket = null;
    private BufferedWriter clientWriter = null;
    private WifiManager.MulticastLock multicastLock = null;

    private static class ClientSession {
        final String clientId;
        final Socket socket;
        final BufferedWriter writer;

        ClientSession(String clientId, Socket socket, BufferedWriter writer) {
            this.clientId = clientId;
            this.socket = socket;
            this.writer = writer;
        }
    }

    public LanMultiplayerBridge(Activity activity, WebView webView) {
        this.activity = activity;
        this.webView = webView;
    }

    private void acquireMulticastLock() {
        try {
            if (multicastLock != null && multicastLock.isHeld()) return;
            WifiManager wifi = (WifiManager) activity.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wifi != null) {
                multicastLock = wifi.createMulticastLock("anomah_royale_lan_lock");
                multicastLock.setReferenceCounted(false);
                multicastLock.acquire();
            }
        } catch (Exception ignored) {
        }
    }

    private void releaseMulticastLock() {
        try {
            if (multicastLock != null && multicastLock.isHeld()) {
                multicastLock.release();
            }
        } catch (Exception ignored) {
        }
    }

    private void dispatchToJs(final String eventType, final String payload) {
        if (webView == null) return;
        try {
            byte[] bytes = (payload != null ? payload : "").getBytes(StandardCharsets.UTF_8);
            final String b64 = Base64.encodeToString(bytes, Base64.NO_WRAP);
            final String safeType = eventType.replace("'", "");
            activity.runOnUiThread(() -> {
                try {
                    webView.evaluateJavascript(
                            "window.__anomahLanNative && window.__anomahLanNative('" + safeType + "','" + b64 + "');",
                            null
                    );
                } catch (Exception ignored) {
                }
            });
        } catch (Exception ignored) {
        }
    }

    private String resolveBestLocalIpv4() {
        String bestFallback = "";
        try {
            Enumeration<NetworkInterface> interfaces = NetworkInterface.getNetworkInterfaces();
            while (interfaces != null && interfaces.hasMoreElements()) {
                NetworkInterface nif = interfaces.nextElement();
                if (!nif.isUp() || nif.isLoopback()) continue;
                String name = nif.getName() != null ? nif.getName().toLowerCase() : "";
                boolean isPreferred = name.contains("wlan") || name.contains("ap") || name.contains("softap") || name.contains("swlan");
                Enumeration<InetAddress> addrs = nif.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    InetAddress addr = addrs.nextElement();
                    if (!(addr instanceof Inet4Address) || addr.isLoopbackAddress()) continue;
                    String ip = addr.getHostAddress();
                    if (ip == null) continue;
                    if (addr.isSiteLocalAddress()) {
                        if (isPreferred) return ip;
                        if (bestFallback.isEmpty()) bestFallback = ip;
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return bestFallback;
    }

    private Set<InetAddress> collectDiscoveryTargets() {
        Set<InetAddress> targets = new LinkedHashSet<>();
        try {
            targets.add(InetAddress.getByName("255.255.255.255"));
        } catch (Exception ignored) {
        }
        try {
            Enumeration<NetworkInterface> interfaces = NetworkInterface.getNetworkInterfaces();
            while (interfaces != null && interfaces.hasMoreElements()) {
                NetworkInterface nif = interfaces.nextElement();
                if (!nif.isUp() || nif.isLoopback()) continue;
                for (InterfaceAddress ia : nif.getInterfaceAddresses()) {
                    InetAddress addr = ia.getAddress();
                    if (!(addr instanceof Inet4Address) || addr.isLoopbackAddress()) continue;
                    if (ia.getBroadcast() != null) {
                        targets.add(ia.getBroadcast());
                    }
                    String ip = addr.getHostAddress();
                    if (ip != null && addr.isSiteLocalAddress()) {
                        int lastDot = ip.lastIndexOf('.');
                        if (lastDot > 0) {
                            String prefix = ip.substring(0, lastDot);
                            try {
                                // Hotspot hosts are almost always .1 even when OEM blocks broadcast
                                targets.add(InetAddress.getByName(prefix + ".1"));
                                targets.add(InetAddress.getByName(prefix + ".255"));
                            } catch (Exception ignored) {
                            }
                        }
                    }
                }
            }
        } catch (Exception ignored) {
        }
        try {
            targets.add(InetAddress.getByName("192.168.43.1"));
            targets.add(InetAddress.getByName("192.168.43.255"));
            targets.add(InetAddress.getByName("192.168.137.1"));
        } catch (Exception ignored) {
        }
        return targets;
    }

    @JavascriptInterface
    public boolean isAvailable() {
        return true;
    }

    @JavascriptInterface
    public String getNetworkInfo() {
        try {
            JSONObject obj = new JSONObject();
            String ip = resolveBestLocalIpv4();
            obj.put("ip", ip);
            obj.put("hasLan", !ip.isEmpty());
            obj.put("hostPort", activeHostPort);
            obj.put("hosting", hostRunning.get());
            obj.put("connected", clientRunning.get());
            return obj.toString();
        } catch (Exception e) {
            return "{\"ip\":\"\",\"hasLan\":false}";
        }
    }

    @JavascriptInterface
    public void updateHostRoomSummary(final String roomSummaryJson) {
        this.hostRoomSummaryJson = roomSummaryJson != null ? roomSummaryJson : "{}";
    }

    @JavascriptInterface
    public void startHost(final String roomSummaryJson) {
        stopHost();
        this.hostRoomSummaryJson = roomSummaryJson != null ? roomSummaryJson : "{}";
        acquireMulticastLock();

        new Thread(() -> {
            ServerSocket boundServer = null;
            for (int port = GAME_PORT_START; port <= GAME_PORT_END; port++) {
                try {
                    ServerSocket ss = new ServerSocket();
                    ss.setReuseAddress(true);
                    ss.bind(new InetSocketAddress("0.0.0.0", port));
                    boundServer = ss;
                    activeHostPort = port;
                    break;
                } catch (Exception ignored) {
                }
            }

            if (boundServer == null) {
                dispatchToJs("host_error", "Could not bind local LAN server port.");
                return;
            }

            serverSocket = boundServer;
            hostRunning.set(true);
            startDiscoveryResponder();

            try {
                JSONObject started = new JSONObject();
                started.put("ip", resolveBestLocalIpv4());
                started.put("port", activeHostPort);
                dispatchToJs("host_started", started.toString());
            } catch (Exception ignored) {
            }

            while (hostRunning.get() && !boundServer.isClosed()) {
                try {
                    final Socket sock = boundServer.accept();
                    sock.setTcpNoDelay(true);
                    final String clientId = "c_" + nextClientSeq.getAndIncrement();
                    final BufferedWriter writer = new BufferedWriter(
                            new OutputStreamWriter(sock.getOutputStream(), StandardCharsets.UTF_8)
                    );
                    final BufferedReader reader = new BufferedReader(
                            new InputStreamReader(sock.getInputStream(), StandardCharsets.UTF_8)
                    );
                    final ClientSession session = new ClientSession(clientId, sock, writer);
                    hostClients.put(clientId, session);
                    dispatchToJs("host_client_connected", clientId);

                    Thread clientReader = new Thread(() -> {
                        try {
                            String line;
                            while (hostRunning.get() && (line = reader.readLine()) != null) {
                                String trimmed = line.trim();
                                if (trimmed.isEmpty()) continue;
                                byte[] decoded = Base64.decode(trimmed, Base64.DEFAULT);
                                String json = new String(decoded, StandardCharsets.UTF_8);
                                JSONObject envelope = new JSONObject();
                                envelope.put("clientId", clientId);
                                envelope.put("payload", json);
                                dispatchToJs("host_packet", envelope.toString());
                            }
                        } catch (Exception ignored) {
                        } finally {
                            hostClients.remove(clientId);
                            try {
                                sock.close();
                            } catch (Exception ignored) {
                            }
                            dispatchToJs("host_client_disconnected", clientId);
                        }
                    }, "AnomahLanHostClient-" + clientId);
                    clientReader.setDaemon(true);
                    clientReader.start();
                } catch (Exception e) {
                    if (hostRunning.get()) {
                        dispatchToJs("host_error", e.getMessage() != null ? e.getMessage() : "Accept error");
                    }
                    break;
                }
            }
        }, "AnomahLanHostServer").start();
    }

    private void startDiscoveryResponder() {
        new Thread(() -> {
            try {
                DatagramSocket ds = new DatagramSocket(null);
                ds.setReuseAddress(true);
                ds.setBroadcast(true);
                ds.bind(new InetSocketAddress("0.0.0.0", DISCOVERY_PORT));
                discoveryResponderSocket = ds;
                byte[] buf = new byte[1024];

                while (hostRunning.get() && !ds.isClosed()) {
                    DatagramPacket packet = new DatagramPacket(buf, buf.length);
                    ds.receive(packet);
                    String msg = new String(packet.getData(), 0, packet.getLength(), StandardCharsets.UTF_8).trim();
                    if (!msg.startsWith("ANOMAH_DISCOVER")) continue;

                    JSONObject reply;
                    try {
                        reply = new JSONObject(hostRoomSummaryJson);
                    } catch (Exception e) {
                        reply = new JSONObject();
                    }
                    String localIp = resolveBestLocalIpv4();
                    if (!localIp.isEmpty()) {
                        reply.put("ip", localIp);
                    }
                    reply.put("port", activeHostPort);
                    byte[] out = ("ANOMAH_HERE|" + reply.toString()).getBytes(StandardCharsets.UTF_8);
                    DatagramPacket resp = new DatagramPacket(out, out.length, packet.getAddress(), packet.getPort());
                    ds.send(resp);
                }
            } catch (Exception ignored) {
            }
        }, "AnomahLanDiscoveryResponder").start();
    }

    @JavascriptInterface
    public void sendToClient(final String clientId, final String json) {
        if (clientId == null || json == null) return;
        sendExecutor.execute(() -> {
            ClientSession session = hostClients.get(clientId);
            if (session == null) return;
            try {
                String b64 = Base64.encodeToString(json.getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP);
                synchronized (session.writer) {
                    session.writer.write(b64);
                    session.writer.write('\n');
                    session.writer.flush();
                }
            } catch (Exception e) {
                hostClients.remove(clientId);
                try {
                    session.socket.close();
                } catch (Exception ignored) {
                }
                dispatchToJs("host_client_disconnected", clientId);
            }
        });
    }

    @JavascriptInterface
    public void broadcastToClients(final String json) {
        if (json == null || hostClients.isEmpty()) return;
        sendExecutor.execute(() -> {
            String b64 = Base64.encodeToString(json.getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP);
            for (ClientSession session : hostClients.values()) {
                try {
                    synchronized (session.writer) {
                        session.writer.write(b64);
                        session.writer.write('\n');
                        session.writer.flush();
                    }
                } catch (Exception e) {
                    hostClients.remove(session.clientId);
                    try {
                        session.socket.close();
                    } catch (Exception ignored) {
                    }
                    dispatchToJs("host_client_disconnected", session.clientId);
                }
            }
        });
    }

    @JavascriptInterface
    public void stopHost() {
        hostRunning.set(false);
        if (discoveryResponderSocket != null) {
            try {
                discoveryResponderSocket.close();
            } catch (Exception ignored) {
            }
            discoveryResponderSocket = null;
        }
        if (serverSocket != null) {
            try {
                serverSocket.close();
            } catch (Exception ignored) {
            }
            serverSocket = null;
        }
        for (ClientSession session : hostClients.values()) {
            try {
                session.socket.close();
            } catch (Exception ignored) {
            }
        }
        hostClients.clear();
        if (!clientRunning.get()) {
            releaseMulticastLock();
        }
    }

    @JavascriptInterface
    public void discoverHosts() {
        acquireMulticastLock();
        new Thread(() -> {
            Map<String, JSONObject> found = new LinkedHashMap<>();
            DatagramSocket socket = null;
            try {
                socket = new DatagramSocket();
                socket.setBroadcast(true);
                socket.setSoTimeout(300);

                byte[] probe = "ANOMAH_DISCOVER".getBytes(StandardCharsets.UTF_8);
                for (InetAddress target : collectDiscoveryTargets()) {
                    try {
                        socket.send(new DatagramPacket(probe, probe.length, target, DISCOVERY_PORT));
                    } catch (Exception ignored) {
                    }
                }

                long deadline = System.currentTimeMillis() + 1200;
                byte[] buf = new byte[4096];
                while (System.currentTimeMillis() < deadline) {
                    try {
                        DatagramPacket pkt = new DatagramPacket(buf, buf.length);
                        socket.receive(pkt);
                        String raw = new String(pkt.getData(), 0, pkt.getLength(), StandardCharsets.UTF_8).trim();
                        if (!raw.startsWith("ANOMAH_HERE|")) continue;
                        String jsonStr = raw.substring("ANOMAH_HERE|".length());
                        JSONObject info = new JSONObject(jsonStr);
                        String senderIp = pkt.getAddress().getHostAddress();
                        if (!info.has("ip") || info.optString("ip").isEmpty()) {
                            info.put("ip", senderIp);
                        }
                        if (!info.has("port")) {
                            info.put("port", GAME_PORT_START);
                        }
                        String key = info.optString("ip") + ":" + info.optInt("port", GAME_PORT_START);
                        found.put(key, info);
                    } catch (Exception ignored) {
                    }
                }
            } catch (Exception ignored) {
            } finally {
                if (socket != null) {
                    try {
                        socket.close();
                    } catch (Exception ignored) {
                    }
                }
                if (!hostRunning.get() && !clientRunning.get()) {
                    releaseMulticastLock();
                }
            }

            JSONArray arr = new JSONArray();
            for (JSONObject item : found.values()) {
                arr.put(item);
            }
            dispatchToJs("discover_result", arr.toString());
        }, "AnomahLanDiscover").start();
    }

    @JavascriptInterface
    public void connectToHost(final String ip, final int port) {
        disconnectClient();
        acquireMulticastLock();
        new Thread(() -> {
            try {
                Socket sock = new Socket();
                sock.connect(new InetSocketAddress(ip, port > 0 ? port : GAME_PORT_START), 4500);
                sock.setTcpNoDelay(true);
                clientSocket = sock;
                clientWriter = new BufferedWriter(
                        new OutputStreamWriter(sock.getOutputStream(), StandardCharsets.UTF_8)
                );
                BufferedReader reader = new BufferedReader(
                        new InputStreamReader(sock.getInputStream(), StandardCharsets.UTF_8)
                );
                clientRunning.set(true);
                dispatchToJs("client_connected", ip + ":" + (port > 0 ? port : GAME_PORT_START));

                String line;
                while (clientRunning.get() && (line = reader.readLine()) != null) {
                    String trimmed = line.trim();
                    if (trimmed.isEmpty()) continue;
                    byte[] decoded = Base64.decode(trimmed, Base64.DEFAULT);
                    String json = new String(decoded, StandardCharsets.UTF_8);
                    dispatchToJs("client_packet", json);
                }
            } catch (Exception e) {
                dispatchToJs("client_error", e.getMessage() != null ? e.getMessage() : "Connection failed");
            } finally {
                boolean wasRunning = clientRunning.getAndSet(false);
                cleanupClientSocket();
                if (wasRunning) {
                    dispatchToJs("client_disconnected", "closed");
                }
            }
        }, "AnomahLanClient").start();
    }

    @JavascriptInterface
    public void sendToHost(final String json) {
        if (json == null || !clientRunning.get()) return;
        sendExecutor.execute(() -> {
            BufferedWriter w = clientWriter;
            if (w == null) return;
            try {
                String b64 = Base64.encodeToString(json.getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP);
                synchronized (w) {
                    w.write(b64);
                    w.write('\n');
                    w.flush();
                }
            } catch (Exception e) {
                disconnectClient();
                dispatchToJs("client_disconnected", "write_error");
            }
        });
    }

    private void cleanupClientSocket() {
        if (clientSocket != null) {
            try {
                clientSocket.close();
            } catch (Exception ignored) {
            }
            clientSocket = null;
        }
        clientWriter = null;
        if (!hostRunning.get()) {
            releaseMulticastLock();
        }
    }

    @JavascriptInterface
    public void disconnectClient() {
        clientRunning.set(false);
        cleanupClientSocket();
    }

    public void cleanup() {
        stopHost();
        disconnectClient();
        sendExecutor.shutdownNow();
        releaseMulticastLock();
    }
}
