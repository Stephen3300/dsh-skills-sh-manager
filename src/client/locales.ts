export const zh = {
  nav: 'Skills.sh 技能管理',
  title: 'Skills.sh 技能管理',
  subtitle: '仅通过 https://www.skills.sh/ 检索、安装与管理本机 DSH 技能',
  tabDiscover: '探索与安装',
  tabManaged: '已安装技能',
} as const

export const en = {
  nav: 'Skills.sh Manager',
  title: 'Skills.sh Skill Manager',
  subtitle: 'Search, install, update, and uninstall DSH skills exclusively from https://www.skills.sh/',
  tabDiscover: 'Discover & Install',
  tabManaged: 'Installed Skills',
} as const

export type LocaleKey = keyof typeof zh
