import React, { useEffect, useState } from 'react';
import { BatteryCharging, Coffee, FolderKanban, Keyboard, Lock, Pipette, Smile, VolumeX } from 'lucide-react';
import { ToolRequest } from '../../types/luma';

export const QuickToolsPanel: React.FC<{ req: ToolRequest }> = ({ req }) => {
  const isAwake = req.toolId === 'starter.keepAwake';
  const isCleanKb = req.toolId === 'starter.cleanKeyboard';
  const [awakeStatus, setAwakeStatus] = useState({ active: false, batteryPercent: 100, onAcPower: true });
  const [lockMouse, setLockMouse] = useState(false);

  useEffect(() => {
    window.luma.getSystemStatus().then((s) =>
      setAwakeStatus({ active: s.keepAwakeActive, batteryPercent: s.batteryPercent, onAcPower: s.onAcPower })
    );
  }, []);

  if (isAwake) {
    return (
      <div className="luma-card" style={{ background: '#fff', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Coffee size={20} />
            <div>
              <div style={{ fontWeight: 750, fontSize: 15 }}>保持电脑唤醒 (Keep Awake)</div>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>阻止系统自动息屏与睡眠；低电量 (≤15%) 时自动安全停止</div>
            </div>
          </div>
          <span style={{ fontSize: 12, color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <BatteryCharging size={14} /> {awakeStatus.batteryPercent}% {awakeStatus.onAcPower ? '(外接电源)' : '(电池)'}
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
          {[
            { label: '1 小时', mins: 60 },
            { label: '3 小时', mins: 180 },
            { label: '8 小时', mins: 480 },
            { label: '一直保持', mins: 0 },
          ].map((opt) => (
            <button
              key={opt.label}
              type="button"
              className="luma-btn primary"
              onClick={async () => {
                const res = await window.luma.setKeepAwake(true, opt.mins || undefined);
                setAwakeStatus({ active: res.active, batteryPercent: res.batteryPercent, onAcPower: res.onAcPower });
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {awakeStatus.active && (
          <button
            type="button"
            className="luma-btn"
            onClick={async () => {
              const res = await window.luma.setKeepAwake(false);
              setAwakeStatus({ active: res.active, batteryPercent: res.batteryPercent, onAcPower: res.onAcPower });
            }}
          >
            关闭保持唤醒
          </button>
        )}
      </div>
    );
  }

  if (isCleanKb) {
    return (
      <div className="luma-card" style={{ background: '#fff', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Keyboard size={20} />
          <div>
            <div style={{ fontWeight: 750, fontSize: 15 }}>清洁锁键盘模式 (Clean Keyboard)</div>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
              暂时屏蔽全部按键方便擦拭键盘。安全解锁：<strong>长按 Ctrl + Alt 1.5 秒</strong> 或 <strong>连按 5 次 Esc</strong>
            </div>
          </div>
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
          <input type="checkbox" checked={lockMouse} onChange={(e) => setLockMouse(e.target.checked)} />
          同时锁定鼠标点击与滚轮
        </label>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          {[
            { label: '锁定 30 秒', sec: 30 },
            { label: '锁定 1 分钟', sec: 60 },
            { label: '锁定 2 分钟', sec: 120 },
          ].map((opt) => (
            <button
              key={opt.sec}
              type="button"
              className="luma-btn primary"
              onClick={() => window.luma.setCleanKeyboard(true, opt.sec, lockMouse)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
      {[
        { title: '清洁锁键盘', sub: '擦拭键盘防误触', icon: <Keyboard size={18} />, onClick: () => window.luma.openToolWindow({ toolId: 'starter.cleanKeyboard', category: 'starter', files: [] }) },
        { title: '屏幕放大取色器', sub: '拾取任意像素 HEX', icon: <Pipette size={18} />, onClick: () => window.luma.openColorPicker() },
        { title: '文件中转暂存架', sub: '临时收拢待处理文件', icon: <FolderKanban size={18} />, onClick: () => window.luma.openFileShelf() },
        { title: 'Windows 软件卸载', sub: '扫描残留并移入回收站', icon: <FolderKanban size={18} />, onClick: () => window.luma.openToolWindow({ toolId: 'files.uninstall', category: 'files', files: [] }) },
        { title: '系统表情符号', sub: '呼出 Emoji 面板 (Win + .)', icon: <Smile size={18} />, onClick: () => window.luma.systemAction('emoji_picker') },
        { title: '静音 / 取消静音', sub: '切换系统主音量静音', icon: <VolumeX size={18} />, onClick: () => window.luma.mediaControl('mute') },
        { title: '立即锁屏', sub: '锁定当前 Windows 会话', icon: <Lock size={18} />, onClick: () => window.luma.systemAction('lock_screen') },
      ].map((item) => (
        <button
          key={item.title}
          type="button"
          className="luma-card"
          onClick={item.onClick}
          style={{ background: '#fff', textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 12 }}
        >
          <div style={{ width: 38, height: 38, borderRadius: 12, background: 'var(--card)', display: 'grid', placeItems: 'center' }}>
            {item.icon}
          </div>
          <div>
            <div style={{ fontWeight: 650, fontSize: 13.5 }}>{item.title}</div>
            <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{item.sub}</div>
          </div>
        </button>
      ))}
    </div>
  );
};
