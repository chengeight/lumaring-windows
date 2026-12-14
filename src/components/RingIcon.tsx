import React from 'react';
import {
  AppWindow,
  ArrowLeftRight,
  AudioLines,
  CircleArrowDown,
  ClipboardList,
  Coffee,
  Combine,
  Copy,
  Crop,
  Ellipsis,
  FileAudio,
  FileText,
  Film,
  Focus,
  FolderInput,
  Gauge,
  Layers,
  LayoutGrid,
  Link,
  Lock,
  Maximize2,
  Moon,
  Music,
  PenTool,
  Pin,
  QrCode,
  Scan,
  Scissors,
  ShieldCheck,
  Signature,
  Sparkles,
  Split,
  Terminal,
  UserSquare,
  Wrench,
} from 'lucide-react';

interface Props {
  name: string;
  size?: number;
  color?: string;
  strokeWidth?: number;
}

export const RingIcon: React.FC<Props> = ({
  name,
  size = 18,
  color = 'currentColor',
  strokeWidth = 1.45,
}) => {
  const props = { size, color, strokeWidth };
  switch (name) {
    case 'arrow-left-right':
      return <ArrowLeftRight {...props} />;
    case 'circle-arrow-down':
      return <CircleArrowDown {...props} />;
    case 'user-square':
      return <UserSquare {...props} />;
    case 'crop':
      return <Crop {...props} />;
    case 'pen-tool':
      return <PenTool {...props} />;
    case 'maximize-2':
      return <Maximize2 {...props} />;
    case 'shield-check':
      return <ShieldCheck {...props} />;
    case 'ellipsis':
      return <Ellipsis {...props} />;
    case 'scissors':
      return <Scissors {...props} />;
    case 'gauge':
      return <Gauge {...props} />;
    case 'split':
      return <Split {...props} />;
    case 'combine':
      return <Combine {...props} />;
    case 'film':
      return <Film {...props} />;
    case 'audio-lines':
      return <AudioLines {...props} />;
    case 'file-audio':
      return <FileAudio {...props} />;
    case 'layers':
      return <Layers {...props} />;
    case 'layout-grid':
      return <LayoutGrid {...props} />;
    case 'signature':
      return <Signature {...props} />;
    case 'lock':
      return <Lock {...props} />;
    case 'pin':
      return <Pin {...props} />;
    case 'file-text':
      return <FileText {...props} />;
    case 'qr-code':
      return <QrCode {...props} />;
    case 'folder-input':
      return <FolderInput {...props} />;
    case 'copy':
      return <Copy {...props} />;
    case 'terminal':
      return <Terminal {...props} />;
    case 'link':
      return <Link {...props} />;
    case 'sparkles':
      return <Sparkles {...props} />;
    case 'clipboard-list':
      return <ClipboardList {...props} />;
    case 'scan':
      return <Scan {...props} />;
    case 'focus':
      return <Focus {...props} />;
    case 'coffee':
      return <Coffee {...props} />;
    case 'app-window':
      return <AppWindow {...props} />;
    case 'moon':
      return <Moon {...props} />;
    case 'music':
      return <Music {...props} />;
    case 'wrench':
      return <Wrench {...props} />;
    default:
      return <Sparkles {...props} />;
  }
};
