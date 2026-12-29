export const CHART_COLORS = {
  slate: '#4F6F7A',
  terracotta: '#A65E43',
  olive: '#697A45',
  plum: '#765A72',
  ochre: '#A4773D',
  teal: '#3E7770',
  rose: '#935F57',
  neutral: '#6D665D',
  paper: '#FFFDF9',
  ink: '#29251F',
  muted: '#81796D',
  grid: '#E4DBCD',
  track: '#EEE8DD',
}

export const CATEGORICAL_COLORS = [
  CHART_COLORS.slate,
  CHART_COLORS.terracotta,
  CHART_COLORS.olive,
  CHART_COLORS.plum,
  CHART_COLORS.ochre,
  CHART_COLORS.teal,
  CHART_COLORS.rose,
  CHART_COLORS.neutral,
]

export const CONTINENT_COLORS = {
  亚洲: CHART_COLORS.terracotta,
  欧洲: CHART_COLORS.slate,
  非洲: CHART_COLORS.olive,
  北美洲: CHART_COLORS.teal,
  南美洲: CHART_COLORS.plum,
  大洋洲: CHART_COLORS.rose,
  其他: CHART_COLORS.neutral,
}

export const EXPENSE_COLORS = {
  交通: CHART_COLORS.slate,
  住宿: CHART_COLORS.plum,
  餐饮: CHART_COLORS.terracotta,
  门票: CHART_COLORS.olive,
  购物: CHART_COLORS.rose,
  其他: CHART_COLORS.neutral,
}

export const SEASON_COLORS = {
  spring: CHART_COLORS.olive,
  summer: CHART_COLORS.terracotta,
  autumn: CHART_COLORS.plum,
  winter: CHART_COLORS.slate,
}

export const COMPANION_COLORS = {
  独行: CHART_COLORS.plum,
  结伴: CHART_COLORS.slate,
  '家庭/多人': CHART_COLORS.terracotta,
}

export const EVALUATION_COLORS = {
  cost: CHART_COLORS.olive,
  pace: CHART_COLORS.terracotta,
  accommodation: CHART_COLORS.slate,
  transport: CHART_COLORS.plum,
  attractions: CHART_COLORS.rose,
  high: CHART_COLORS.olive,
  medium: CHART_COLORS.ochre,
  low: CHART_COLORS.terracotta,
}

export const axisStyle = { fontSize: 10, fill: CHART_COLORS.muted }
export const tooltipStyle = {
  contentStyle: { background: CHART_COLORS.paper, border: `1px solid ${CHART_COLORS.grid}`, borderRadius: 8 },
  labelStyle: { color: CHART_COLORS.ink },
  itemStyle: { color: CHART_COLORS.ink },
}
