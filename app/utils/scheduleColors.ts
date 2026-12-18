type AppointmentLike = {
    id: number
    status: string
}

export type AppointmentColors = {
    backgroundColor: string
    borderColor: string
    textColor: string
}

// Cores da agenda que o negócio pode escolher nas Definições. Cada tipo é
// uma só cor; texto, contorno e riscas derivam dela.
export type ScheduleColorPalette = {
    appointment: string
    next_appointment: string
    no_show: string
    block: string
}

export const DEFAULT_SCHEDULE_COLORS: ScheduleColorPalette = {
    appointment: '#0b0b0f',
    next_appointment: '#d7ff3e',
    no_show: '#f0ece2',
    block: '#ef4444',
}

export const SCHEDULE_COLOR_LABELS: Record<keyof ScheduleColorPalette, { label: string; hint: string }> = {
    appointment: { label: 'Marcação', hint: 'Marcações confirmadas.' },
    next_appointment: { label: 'Próxima marcação', hint: 'Contorno da próxima marcação do dia.' },
    no_show: { label: 'Cliente não apareceu', hint: 'Marcações marcadas como "não apareceu".' },
    block: { label: 'Bloqueio', hint: 'Bloqueios (às riscas).' },
}

export const resolveScheduleColors = (custom?: Partial<ScheduleColorPalette> | null): ScheduleColorPalette => ({
    ...DEFAULT_SCHEDULE_COLORS,
    ...Object.fromEntries(
        Object.entries(custom || {}).filter(([, value]) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value))
    ),
})

const hexToRgb = (hex: string) => {
    const value = hex.replace('#', '')
    return {
        r: parseInt(value.slice(0, 2), 16),
        g: parseInt(value.slice(2, 4), 16),
        b: parseInt(value.slice(4, 6), 16),
    }
}

const rgbToHex = ({ r, g, b }: { r: number; g: number; b: number }) =>
    `#${[r, g, b].map((channel) => Math.round(Math.min(255, Math.max(0, channel))).toString(16).padStart(2, '0')).join('')}`

// amount 0..1: 0 = cor original, 1 = branco (mix) / preto (darken)
const mixWithWhite = (hex: string, amount: number) => {
    const { r, g, b } = hexToRgb(hex)
    return rgbToHex({ r: r + (255 - r) * amount, g: g + (255 - g) * amount, b: b + (255 - b) * amount })
}

const darken = (hex: string, amount: number) => {
    const { r, g, b } = hexToRgb(hex)
    return rgbToHex({ r: r * (1 - amount), g: g * (1 - amount), b: b * (1 - amount) })
}

export const withAlpha = (hex: string, alpha: number) => {
    const { r, g, b } = hexToRgb(hex)
    return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

const isLight = (hex: string) => {
    const { r, g, b } = hexToRgb(hex)
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6
}

const readableText = (hex: string) => (isLight(hex) ? '#0b0b0f' : '#ffffff')

export const getAppointmentColors = (
    appointment: AppointmentLike,
    isNext: boolean,
    palette: ScheduleColorPalette = DEFAULT_SCHEDULE_COLORS,
): AppointmentColors => {
    if (appointment.status === 'no_show') {
        return {
            backgroundColor: palette.no_show,
            borderColor: darken(palette.no_show, 0.12),
            textColor: isLight(palette.no_show) ? '#5c5748' : '#ffffff',
        }
    }

    // A próxima marcação tem o fundo das outras marcações e destaca-se só
    // pelo contorno/barra (um fundo diferente confundia-se com espaço livre).
    return {
        backgroundColor: palette.appointment,
        borderColor: isNext ? palette.next_appointment : palette.appointment,
        textColor: readableText(palette.appointment),
    }
}

export const getBlockColors = (palette: ScheduleColorPalette = DEFAULT_SCHEDULE_COLORS): AppointmentColors => {
    return {
        backgroundColor: mixWithWhite(palette.block, 0.85),
        borderColor: palette.block,
        textColor: darken(palette.block, 0.45),
    }
}

// Variáveis CSS usadas nas riscas dos bloqueios e na barra da próxima
// marcação (no telemóvel e no computador).
export const getScheduleCssVars = (palette: ScheduleColorPalette = DEFAULT_SCHEDULE_COLORS) => ({
    '--tf-block-stripe': withAlpha(palette.block, 0.22),
    '--tf-next-color': palette.next_appointment,
})

export const getClosedDayColors = (): AppointmentColors => {
    return { backgroundColor: 'rgba(100, 116, 139, 0.18)', borderColor: '#64748b', textColor: '#334155' }
}

type AppointmentWithStart = AppointmentLike & { start_at: string }

export const findNextAppointmentId = (appointments: AppointmentWithStart[]): number | null => {
    const now = Date.now()
    let candidate: AppointmentWithStart | null = null

    for (const appointment of appointments) {
        if (appointment.status !== 'confirmed') {
            continue
        }

        if (new Date(appointment.start_at).getTime() < now) {
            continue
        }

        if (!candidate || new Date(appointment.start_at).getTime() < new Date(candidate.start_at).getTime()) {
            candidate = appointment
        }
    }

    return candidate?.id ?? null
}
