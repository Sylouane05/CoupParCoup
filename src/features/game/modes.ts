export type GameMode = 'classic' | 'marathon' | 'sandbox'

export const modeLabels: Record<GameMode, string> = {
  classic: 'Classique',
  marathon: 'Marathon',
  sandbox: 'Bac à sable',
}

export function prepareQuestions(series: [string, string[]][]) {
  const unique = new Map<string, { seriesId: string; position: number }>()
  for (const [seriesId, ids] of series) {
    ids.forEach((id, position) => {
      if (!unique.has(id)) unique.set(id, { seriesId, position })
    })
  }

  const questionIds = [...unique.keys()]
  for (let index = questionIds.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1))
    const question = questionIds[index]
    questionIds[index] = questionIds[other]
    questionIds[other] = question
  }
  const sources = Object.fromEntries(questionIds.map((id, slot) => [id, { ...unique.get(id)!, slot }]))
  return { questionIds, sources }
}
