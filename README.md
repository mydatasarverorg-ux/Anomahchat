# Anomah Chat

**Version:** `MA020` (`1.0.20` · Build `120`)  
**Release Date:** 2026-12-28  
**Owner & Publisher:** Mahi Muhtasim  
**Availability:** Web, PWA & Android APK  

---

## Overview

**Anomah Chat** is a private, proprietary real-time communication platform designed for fast, reliable everyday messaging and calling across desktop and mobile devices.

---

## Core Capabilities

- **Direct & Group Messaging:** Instant one-to-one conversations and managed group chats with replies, message reactions, editing, and read indicators.
- **Voice & Photo Sharing:** Seamless sharing of voice notes and images within conversations.
- **Audio & Video Calling:** Real-time one-to-one voice and video calls with live controls.
- **Quick Connect:** Connect effortlessly with contacts using personal invite links and QR codes.
- **Event & UI Studio (Admin):** Global event banners (text, image/GIF, looping video) and admin-controlled navigation order and decorations.
- **Personalization:** Instant switching between **English** and **বাংলা**, along with selectable visual themes.

---

## Latest Release — `MA020` (Build `120`)

- **APK Login Reliability:** Upgraded the Android Google Sign-In dialog with a themed header, loading progress bar, close (`✕`) button, and clear error/retry states instead of a blank screen, plus safer post-login window teardown.
- **Faster & Non-Blocking Sign-In:** Removed blocking pre-login database waits so Google Sign-In preserves its click gesture and Email/Password login starts immediately.
- **WebView Stability & Timeouts:** Switched Android WebView Firestore caching to single-tab persistence with a memory fallback and added timeout guards across profile/session sync calls.
- **Event & UI Studio:** Added admin-only global event banners and drag-and-drop navigation customization.

---

## Proprietary Notice & Terms of Use

© **Mahi Muhtasim**. All Rights Reserved.

This software and all associated assets, design elements, interfaces, and compiled distributions are **strictly proprietary and confidential**.

- **No Open-Source License:** No license or permission is granted to copy, modify, fork, mirror, publish, or redistribute any part of this application.
- **No Reverse Engineering:** Decompiling, disassembling, scraping, inspecting, or attempting to derive or replicate the underlying source code, architecture, or behavior is strictly prohibited.
- **Authorized Use Only:** Access and use are limited strictly to authorized end users through official releases distributed by the owner.

Unauthorized reproduction, distribution, or commercial exploitation in whole or in part is strictly forbidden.
