import { RotateCcw, Settings, X } from 'lucide-react';
import {
  DEFAULT_ROYALE_SETTINGS,
  type RoyaleControlSettings,
} from './loadoutAndSettings';

interface RoyaleSettingsModalProps {
  language: 'en' | 'bn';
  settings: RoyaleControlSettings;
  onChange: (next: RoyaleControlSettings) => void;
  onClose: () => void;
}

export function RoyaleSettingsModal({
  language,
  settings,
  onChange,
  onClose,
}: RoyaleSettingsModalProps) {
  const bn = language === 'bn';

  const update = (patch: Partial<RoyaleControlSettings>) => {
    onChange({ ...settings, ...patch });
  };

  const resetDefaults = () => {
    onChange({ ...DEFAULT_ROYALE_SETTINGS });
  };

  return (
    <div
      className="absolute inset-0 z-40 bg-black/75 flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg max-h-[90%] rounded-2xl bg-slate-900 border border-slate-700 text-white shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-bold">
              {bn ? 'সেনসিটিভিটি ও কন্ট্রোল সেটিংস' : 'Sensitivity & Controls'}
            </h3>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={resetDefaults}
              className="h-8 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-300 flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{bn ? 'রিসেট' : 'Reset'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-8 w-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
              aria-label={bn ? 'বন্ধ করুন' : 'Close'}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 overflow-y-auto space-y-4">
          {/* Sensitivity Sliders */}
          <div className="space-y-3">
            <div className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">
              {bn ? 'ক্যামেরা ও শুটিং সেনসিটিভিটি' : 'Camera & Fire Sensitivity'}
            </div>

            <SensitivitySlider
              label={bn ? 'জেনারেল ক্যামেরা (ফ্রি লুক)' : 'General Look Sensitivity'}
              hint={bn ? 'ডান পাশ দিয়ে স্ক্রিন ঘোরানোর গতি' : 'Swipe speed across the right side'}
              value={settings.generalSens}
              onChange={(v) => update({ generalSens: v })}
            />

            <SensitivitySlider
              label={bn ? 'ফায়ার বাটন ড্র্যাগ (শুট + ঘোরা)' : 'Fire-Button Drag Aim'}
              hint={bn ? 'ফায়ার চেপে ধরে আঙুল স্লাইড করে লক্ষ্য ঘোরানো' : 'Drag finger directly on Fire button to track targets'}
              value={settings.fireDragSens}
              onChange={(v) => update({ fireDragSens: v })}
            />

            <SensitivitySlider
              label={bn ? 'স্কোপ / ADS সেনসিটিভিটি' : 'Scope / ADS Sensitivity'}
              hint={bn ? 'স্কোপ অন থাকা অবস্থায় ঘোরানোর গতি' : 'Aiming speed while zoomed in'}
              value={settings.scopeSens}
              onChange={(v) => update({ scopeSens: v })}
            />
          </div>

          {/* Toggles Grid */}
          <div className="space-y-2 pt-2 border-t border-slate-800">
            <div className="text-[11px] font-bold text-sky-400 uppercase tracking-wider">
              {bn ? 'শুট ও অ্যাসিস্ট অপশন' : 'Combat & Assist Controls'}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <SettingToggle
                label={bn ? 'বাম ফায়ার বাটন (Left Fire)' : 'Left Fire Button'}
                hint={bn ? 'বাম বুড়ো আঙুল দিয়ে আলাদা শুট বাটন' : 'Extra left-thumb fire button for moving + aiming'}
                checked={settings.leftFireBtn}
                onToggle={() => update({ leftFireBtn: !settings.leftFireBtn })}
              />
              <SettingToggle
                label={bn ? 'এইম অ্যাসিস্ট (Aim Assist)' : 'Aim Assist'}
                hint={bn ? 'শত্রুর কাছাকাছি নিশানা স্থির রাখতে সাহায্য' : 'Gentle crosshair lock assistance on enemies'}
                checked={settings.aimAssist}
                onToggle={() => update({ aimAssist: !settings.aimAssist })}
              />
              <SettingToggle
                label={bn ? 'অটো লুট পিকআপ' : 'Auto Loot Pickup'}
                hint={bn ? 'কাছে গেলে অটো গান ও হেলথ নেবে' : 'Automatically pick up nearby gear'}
                checked={settings.autoPickup}
                onToggle={() => update({ autoPickup: !settings.autoPickup })}
              />
              <SettingToggle
                label={bn ? 'ইনভার্ট Y-অ্যাক্সিস' : 'Invert Camera Pitch'}
                hint={bn ? 'উপরে-নিচে দেখার দিক উল্টানো' : 'Reverse up/down camera drag'}
                checked={settings.invertY}
                onToggle={() => update({ invertY: !settings.invertY })}
              />
            </div>
          </div>

          {/* Graphics Quality */}
          <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-white">
                {bn ? 'গ্রাফিক্স কোয়ালিটি' : '3D Graphics Quality'}
              </div>
              <div className="text-[10.5px] text-slate-400">
                {bn ? 'ল্যাগ হলে LOW বেছে নিন' : 'Choose LOW for older phones'}
              </div>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800">
              {(['low', 'high'] as const).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => update({ graphics: q })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                    settings.graphics === q
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {q === 'high' ? (bn ? 'HIGH (শ্যাডো)' : 'HIGH') : bn ? 'LOW (স্মুথ)' : 'LOW'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 border-t border-slate-800 bg-slate-950/60 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
          >
            {bn ? 'সেভ ও বন্ধ করুন' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
}

function SensitivitySlider({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: number;
  onChange: (val: number) => void;
}) {
  return (
    <div className="p-2.5 rounded-xl bg-slate-950/75 border border-slate-800 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-white truncate">{label}</div>
          <div className="text-[10px] text-slate-400 truncate">{hint}</div>
        </div>
        <span className="text-xs font-mono font-bold text-emerald-400 tabular-nums shrink-0">
          {value}%
        </span>
      </div>
      <input
        type="range"
        min={25}
        max={200}
        step={5}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-emerald-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
      />
    </div>
  );
}

function SettingToggle({
  label,
  hint,
  checked,
  onToggle,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="p-2.5 rounded-xl bg-slate-950/75 border border-slate-800 hover:border-slate-700 flex items-center justify-between gap-2 text-left cursor-pointer"
    >
      <div className="min-w-0">
        <div className="text-[11.5px] font-semibold text-white truncate">{label}</div>
        <div className="text-[10px] text-slate-400 truncate">{hint}</div>
      </div>
      <div
        className={`w-10 h-5 rounded-full transition relative shrink-0 ${
          checked ? 'bg-emerald-500' : 'bg-slate-700'
        }`}
      >
        <span
          className={`block w-3.5 h-3.5 bg-white rounded-full shadow transition-transform mt-[3px] ${
            checked ? 'translate-x-[22px]' : 'translate-x-[3px]'
          }`}
        />
      </div>
    </button>
  );
}
