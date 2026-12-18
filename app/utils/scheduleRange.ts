// Que horas mostrar na agenda: só o horário útil (o horário de trabalho),
// alargado apenas quando há marcações/bloqueios fora dele - assim uma
// marcação às 20h aparece, mas não se mostram 7h-22h vazias por defeito.

type TimeRange = { start_time: string; end_time: string }
type DateRange = { start_at: string; end_at: string }

export type VisibleHours = { start: number; end: number }

// Bloqueios de dia inteiro (ex.: férias) não devem esticar a agenda para
// 0h-24h - só contam eventos "normais", até este tamanho.
const MAX_EVENT_MINUTES_FOR_RANGE = 12 * 60

const timeToMinutes = (time: string) => {
    const [hour, minute] = time.split(':').map(Number)
    return (hour ?? 0) * 60 + (minute ?? 0)
}

const localMinutes = (date: Date) => date.getHours() * 60 + date.getMinutes()

export const computeVisibleHours = (
    workingHours: TimeRange[],
    events: DateRange[],
    fallback: VisibleHours = { start: 8, end: 20 },
): VisibleHours => {
    let min = Infinity
    let max = -Infinity

    for (const hour of workingHours) {
        min = Math.min(min, timeToMinutes(hour.start_time))
        max = Math.max(max, timeToMinutes(hour.end_time))
    }

    for (const event of events) {
        const start = new Date(event.start_at)
        const end = new Date(event.end_at)
        const duration = (end.getTime() - start.getTime()) / 60000

        if (duration <= 0 || duration > MAX_EVENT_MINUTES_FOR_RANGE) {
            continue
        }

        const sameDay = start.toDateString() === end.toDateString()

        min = Math.min(min, sameDay ? localMinutes(start) : 0)
        max = Math.max(max, sameDay ? localMinutes(end) : 24 * 60)
    }

    if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
        return fallback
    }

    return {
        start: Math.max(0, Math.floor(min / 60)),
        end: Math.min(24, Math.ceil(max / 60)),
    }
}
