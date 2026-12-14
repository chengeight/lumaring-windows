import React, { useEffect, useState } from 'react';
import { FolderOpen, Info, QrCode, Sparkles, Trash2 } from 'lucide-react';
import { AppLeftoverItem, InstalledAppInfo, OrganizePreview, ToolRequest } from '../../types/luma';

function fmtSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(2)} MB`;
}

export const FilesTool: React.FC<{ req: ToolRequest }> = ({ req }) => {
  const initialTab = req.toolId.split('.')[1] || 'info';
  const [tab, setTab] = useState(initialTab);
  const [files, setFiles] = useState(req.files.map((f) => f.path));
  const [favFolders, setFavFolders] = useState<string[]>([]);

  // Organize folder
  const [orgPreview, setOrgPreview] = useState<OrganizePreview | null>(null);

  // Info / Rename
  const [fileInfo, setFileInfo] = useState<{
    name: string;
    path: string;
    size: number;
    createdAt: number;
    modifiedAt: number;
    ext: string;
    sha256: string;
    isDirectory: boolean;
  } | null>(null);
  const [newName, setNewName] = useState('');

  // LAN Share
  const [shareInfo, setShareInfo] = useState<{ url: string; fileName: string; size: number } | null>(null);

  // App Uninstaller
  const [apps, setApps] = useState<InstalledAppInfo[]>([]);
  const [appQuery, setAppQuery] = useState('');
  const [selectedApp, setSelectedApp] = useState<InstalledAppInfo | null>(null);
  const [leftovers, setLeftovers] = useState<AppLeftoverItem[]>([]);
  const [selectedLeftovers, setSelectedLeftovers] = useState<Record<string, boolean>>({});

  const primary = files[0];

  useEffect(() => {
    window.luma.getSettings().then((s) => setFavFolders(s.favoriteFolders));
    return () => {
      window.luma.filesStopLanShare().catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (!primary) return;
    if (tab === 'info' || tab === 'rename') {
      window.luma.filesInfo(primary).then((info) => {
        setFileInfo(info);
        setNewName(info.name);
      });
    } else if (tab === 'organize') {
      window.luma.filesOrganizePreview(primary).then(setOrgPreview);
    } else if (tab === 'lanShare') {
      window.luma.filesStartLanShare(primary).then(setShareInfo);
    }
  }, [tab, primary]);

  useEffect(() => {
    if (tab === 'uninstall' && apps.length === 0) {
      window.luma.appsListInstalled().then(setApps);
    }
  }, [tab]);

  const scanApp = async (appInfo: InstalledAppInfo) => {
    setSelectedApp(appInfo);
    const items = await window.luma.appsScanLeftovers(appInfo.name, appInfo.installLocation);
    setLeftovers(items);
    const map: Record<string, boolean> = {};
    items.forEach((it) => (map[it.path] = true));
    setSelectedLeftovers(map);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="luma-pill-tabs" style={{ flexWrap: 'wrap' }}>
        {[
          { id: 'moveTo', label: '移动到…' },
          { id: 'copyTo', label: '复制到…' },
          { id: 'organize', label: '整理文件夹' },
          { id: 'uninstall', label: '软件卸载清理' },
          { id: 'lanShare', label: '局域网快传' },
          { id: 'info', label: '详情与哈希' },
        ].map((t) => (
          <button key={t.id} type="button" className={`luma-pill-tab ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      {(tab === 'moveTo' || tab === 'copyTo') && (
        <div className="luma-card" style={{ background: '#fff', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontWeight: 700, fontSize: 14 }}>
            {tab === 'moveTo' ? '选择移动目标位置 (支持一键撤销)' : '选择复制目标位置'}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {favFolders.map((dir) => (
              <button
                key={dir}
                type="button"
                className="luma-btn"
                style={{ justifyContent: 'space-between', borderRadius: 12, padding: '10px 14px' }}
                onClick={() => (tab === 'moveTo' ? window.luma.filesMove(files, dir) : window.luma.filesCopy(files, dir))}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <FolderOpen size={15} /> {dir}
                </span>
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>{tab === 'moveTo' ? '移至此处' : '复制到此'}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            className="luma-btn primary"
            onClick={async () => {
              const dirs = await window.luma.selectFiles({ directory: true });
              if (dirs[0]) {
                if (tab === 'moveTo') await window.luma.filesMove(files, dirs[0]);
                else await window.luma.filesCopy(files, dirs[0]);
              }
            }}
          >
            浏览其他文件夹…
          </button>
        </div>
      )}

      {tab === 'organize' && (
        <div className="luma-card" style={{ background: '#fff', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>按文件类型自动归类整理</div>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>{orgPreview?.folderPath || primary || '请选择要整理的文件夹'}</div>
            </div>
            <button
              type="button"
              className="luma-btn"
              onClick={async () => {
                const dirs = await window.luma.selectFiles({ directory: true });
                if (dirs[0]) {
                  setFiles([dirs[0]]);
                  setOrgPreview(await window.luma.filesOrganizePreview(dirs[0]));
                }
              }}
            >
              选择文件夹…
            </button>
          </div>
          {orgPreview && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                {orgPreview.categories.map((c) => (
                  <div key={c.name} style={{ background: 'var(--card)', padding: '10px 12px', borderRadius: 12 }}>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{c.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>{c.count} 个文件 · {fmtSize(c.totalBytes)}</div>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="luma-btn primary"
                  disabled={orgPreview.items.length === 0}
                  onClick={async () => {
                    await window.luma.filesOrganizeApply(orgPreview.folderPath);
                    setOrgPreview(await window.luma.filesOrganizePreview(orgPreview.folderPath));
                  }}
                >
                  <Sparkles size={14} /> 立即整理 {orgPreview.items.length} 个文件 (支持 Undo)
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'uninstall' && (
        <div className="luma-card" style={{ background: '#fff', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input
            className="luma-input"
            placeholder="搜索已安装的 Windows 软件名称…"
            value={appQuery}
            onChange={(e) => setAppQuery(e.target.value)}
          />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div style={{ maxHeight: 280, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {apps
                .filter((a) => !appQuery || a.name.toLowerCase().includes(appQuery.toLowerCase()))
                .slice(0, 60)
                .map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => scanApp(a)}
                    style={{
                      textAlign: 'left',
                      padding: '8px 10px',
                      borderRadius: 10,
                      border: selectedApp?.id === a.id ? '1.5px solid var(--ink)' : '1px solid var(--line)',
                      background: selectedApp?.id === a.id ? 'var(--card)' : '#fff',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontWeight: 650, fontSize: 12.5 }}>{a.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>{a.publisher || 'Unknown'} {a.version}</div>
                  </button>
                ))}
            </div>

            <div style={{ background: 'var(--card)', borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontWeight: 700, fontSize: 13 }}>
                {selectedApp ? `${selectedApp.name} · 扫描到的残留目录` : '在左侧选择软件以扫描 AppData 残留'}
              </div>
              <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                {leftovers.map((lv) => (
                  <label key={lv.path} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 11.5, background: '#fff', padding: 8, borderRadius: 8 }}>
                    <input
                      type="checkbox"
                      checked={Boolean(selectedLeftovers[lv.path])}
                      onChange={(e) => setSelectedLeftovers((m) => ({ ...m, [lv.path]: e.target.checked }))}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 650 }}>{lv.kind} · {fmtSize(lv.sizeBytes)}</div>
                      <div style={{ color: 'var(--muted)', wordBreak: 'break-all' }}>{lv.path}</div>
                    </div>
                  </label>
                ))}
              </div>
              {selectedApp && (
                <button
                  type="button"
                  className="luma-btn primary"
                  onClick={() =>
                    window.luma.appsUninstall(
                      selectedApp,
                      Object.entries(selectedLeftovers).filter(([, v]) => v).map(([k]) => k)
                    )
                  }
                >
                  <Trash2 size={14} /> 卸载并将残留移至回收站
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'lanShare' && (
        <div className="luma-card" style={{ background: '#fff', textAlign: 'center', padding: 24 }}>
          <QrCode size={42} style={{ margin: '0 auto 10px' }} />
          {shareInfo ? (
            <>
              <div style={{ fontWeight: 700, fontSize: 15 }}>{shareInfo.fileName}</div>
              <div style={{ fontSize: 12.5, color: 'var(--muted)', margin: '6px 0 12px' }}>
                同一局域网设备打开下方地址即可免登录下载 ({fmtSize(shareInfo.size)})
              </div>
              <div style={{ fontFamily: 'var(--mono)', fontSize: 13, background: 'var(--card)', padding: '10px 14px', borderRadius: 12, userSelect: 'text' }}>
                {shareInfo.url}
              </div>
              <div style={{ marginTop: 12 }}>
                <button type="button" className="luma-btn primary" onClick={() => window.luma.copyText(shareInfo.url)}>复制局域网链接</button>
              </div>
            </>
          ) : (
            <div style={{ color: 'var(--muted)' }}>请先选择要分享的文件</div>
          )}
        </div>
      )}

      {tab === 'info' && fileInfo && (
        <div className="luma-card" style={{ background: '#fff', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
            <Info size={16} /> 文件属性与快速重命名
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input className="luma-input" value={newName} onChange={(e) => setNewName(e.target.value)} />
            <button
              type="button"
              className="luma-btn primary"
              onClick={async () => {
                const res = await window.luma.filesRename(fileInfo.path, newName);
                setFiles([res.output]);
              }}
            >
              重命名
            </button>
          </div>
          <div style={{ fontSize: 12.5, display: 'flex', flexDirection: 'column', gap: 6, color: 'var(--ink-2)' }}>
            <div>大小: <strong>{fmtSize(fileInfo.size)}</strong> ({fileInfo.size} bytes)</div>
            <div>修改时间: <strong>{new Date(fileInfo.modifiedAt).toLocaleString()}</strong></div>
            <div>路径: <code style={{ fontFamily: 'var(--mono)' }}>{fileInfo.path}</code></div>
            {fileInfo.sha256 && (
              <div>SHA-256: <code style={{ fontFamily: 'var(--mono)', fontSize: 11, wordBreak: 'break-all' }}>{fileInfo.sha256}</code></div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
