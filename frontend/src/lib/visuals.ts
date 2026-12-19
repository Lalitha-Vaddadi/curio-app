export interface LessonPalette {
  cardBg: string
  thumbBg: string
  badgeBg: string
  accentHex: string
}

const FORMAT_PALETTES: Record<string, LessonPalette> = {
  animated: {
    cardBg: 'from-[#D8B4FE] via-[#C084FC] to-[#9333EA]',
    thumbBg: 'from-[#A855F7] via-[#EC4899] to-[#F97316]',
    badgeBg: 'bg-white/25 text-white',
    accentHex: '#CFA8FA',
  },
  interactive: {
    cardBg: 'from-[#F5D0FE] via-[#E879F9] to-[#9333EA]',
    thumbBg: 'from-[#6366F1] via-[#8B5CF6] to-[#EC4899]',
    badgeBg: 'bg-white/25 text-white',
    accentHex: '#E879F9',
  },
  diagram: {
    cardBg: 'from-[#C4B5FD] via-[#818CF8] to-[#4F46E5]',
    thumbBg: 'from-[#3B82F6] via-[#6366F1] to-[#A855F7]',
    badgeBg: 'bg-white/25 text-white',
    accentHex: '#818CF8',
  },
  short_video: {
    cardBg: 'from-[#FBCFE8] via-[#F472B6] to-[#A855F7]',
    thumbBg: 'from-[#EC4899] via-[#A855F7] to-[#6366F1]',
    badgeBg: 'bg-white/25 text-white',
    accentHex: '#F472B6',
  },
  text_visual: {
    cardBg: 'from-[#FDE68A] via-[#FCA5A5] to-[#C084FC]',
    thumbBg: 'from-[#F59E0B] via-[#EC4899] to-[#8B5CF6]',
    badgeBg: 'bg-black/20 text-white',
    accentHex: '#FCA5A5',
  },
  audio: {
    cardBg: 'from-[#A7F3D0] via-[#34D399] to-[#0D9488]',
    thumbBg: 'from-[#10B981] via-[#06B6D4] to-[#6366F1]',
    badgeBg: 'bg-black/20 text-white',
    accentHex: '#34D399',
  },
}

export function getLessonPalette(format: string): LessonPalette {
  return FORMAT_PALETTES[format] || FORMAT_PALETTES.animated
}

// Tactile folder color themes inspired by Image 3 (Saved Folders)
export interface FolderTheme {
  body: string
  tab: string
  text: string
  subtext: string
  badgeBg: string
}

export const FOLDER_THEMES: FolderTheme[] = [
  { body: '#FFD426', tab: '#E6B800', text: '#1A1608', subtext: 'rgba(26,22,8,0.68)', badgeBg: '#1A1608' },
  { body: '#2B7FFF', tab: '#1A62D6', text: '#FFFFFF', subtext: 'rgba(255,255,255,0.8)', badgeBg: '#0E3B8A' },
  { body: '#FF9A1F', tab: '#E07D00', text: '#1F1304', subtext: 'rgba(31,19,4,0.7)', badgeBg: '#1F1304' },
  { body: '#D4C2F8', tab: '#B89EEB', text: '#181326', subtext: 'rgba(24,19,38,0.68)', badgeBg: '#4C2E8A' },
  { body: '#FF5E57', tab: '#E03F38', text: '#FFFFFF', subtext: 'rgba(255,255,255,0.82)', badgeBg: '#8A1914' },
  { body: '#2FD180', tab: '#19B065', text: '#092417', subtext: 'rgba(9,36,23,0.72)', badgeBg: '#0B4D2D' },
]

export function getFolderTheme(index: number): FolderTheme {
  return FOLDER_THEMES[index % FOLDER_THEMES.length]
}

export function formatCompactCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`
  return String(n)
}
