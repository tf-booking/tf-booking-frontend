import {
    DEFAULT_SCHEDULE_COLORS,
    resolveScheduleColors,
    type ScheduleColorPalette,
} from '~/utils/scheduleColors'

// Cores da agenda do negócio (Definições > Cores da agenda), partilhadas
// entre a agenda do computador e a do telemóvel.
export const useScheduleColors = () => {
    const palette = useState<ScheduleColorPalette>('schedule-colors', () => ({ ...DEFAULT_SCHEDULE_COLORS }))
    const { apiFetch } = useApi()

    const setPalette = (custom?: Partial<ScheduleColorPalette> | null) => {
        palette.value = resolveScheduleColors(custom)
    }

    const loadPalette = async (businessUuid?: string | null) => {
        try {
            const response = await apiFetch<{ schedule_colors?: Partial<ScheduleColorPalette> }>(
                '/businesses/me-settings/',
                { query: businessUuid ? { business_uuid: businessUuid } : {}, silent: true },
            )
            setPalette(response.schedule_colors)
        } catch (error) {
            // Sem definições, ficam as cores por defeito.
            console.error('Erro ao carregar cores da agenda:', error)
        }
    }

    return { palette, setPalette, loadPalette }
}
