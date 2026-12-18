<template>
    <div ref="rootRef" class="smb-root" :style="scheduleCssVars">
        <div class="smb-grid" :style="{ gridTemplateColumns: `52px repeat(${staffMembers.length}, minmax(120px, 1fr))` }">
            <div class="smb-corner"></div>

            <div v-for="staff in staffMembers" :key="`head-${staff.id}`" class="smb-head">
                <span class="smb-head-avatar">
                    <img
                        v-if="isPro && staff.avatar_url"
                        :src="staff.avatar_url"
                        :style="{ objectPosition: staff.avatar_position }"
                        :alt="staff.name"
                    />
                    <template v-else>{{ initials(staff.name) }}</template>
                </span>
                <span class="smb-head-name">{{ staff.name }}</span>
            </div>

            <div class="smb-time-axis" :style="{ height: `${totalHeight}px` }">
                <span
                    v-for="slot in timeSlots"
                    v-show="slot.minutes > 0"
                    :key="slot.minutes"
                    class="smb-time-label"
                    :style="{ top: `${slot.minutes * pxPerMinute}px` }"
                >
                    {{ slot.label }}
                </span>
            </div>

            <div
                v-for="staff in staffMembers"
                :key="`col-${staff.id}`"
                class="smb-column"
                :style="{ height: `${totalHeight}px`, '--smb-slot-height': `${slotHeightPx}px` }"
                @click.self="(event) => handleColumnClick(event, staff.id)"
            >
                <div
                    v-for="segment in offHoursByStaff[staff.id] || []"
                    :key="`off-${segment.start}`"
                    class="smb-off-hours"
                    :style="{ top: `${segment.start * pxPerMinute}px`, height: `${(segment.end - segment.start) * pxPerMinute}px` }"
                ></div>

                <div
                    v-if="closedReason"
                    class="smb-closed-day"
                    :style="{ height: `${totalHeight}px` }"
                ></div>

                <div
                    v-for="item in layoutItemsByStaff[staff.id] || []"
                    :key="item.key"
                    class="smb-event"
                    :class="{
                        'is-block': item.type === 'block',
                        'is-next': item.type === 'appointment' && (item.source as Appointment).id === nextAppointmentId,
                    }"
                    :style="eventStyle(
                        item.start_at,
                        item.end_at,
                        item.type === 'block'
                            ? blockColors
                            : getAppointmentColors(item.source as Appointment, (item.source as Appointment).id === nextAppointmentId, palette),
                        item.column,
                        item.columnCount
                    )"
                    @click="item.type === 'block' ? $emit('open-block', item.source as StaffBlock) : $emit('open-appointment', item.source as Appointment)"
                >
                    <p v-if="item.type === 'block'" class="smb-event-line">
                        <strong>{{ (item.source as StaffBlock).reason || 'Bloqueado' }}</strong>
                    </p>
                    <p v-else class="smb-event-line">
                        <strong>{{ (item.source as Appointment).customer_name || 'Cliente' }}</strong>
                        <span> · {{ (item.source as Appointment).service_name || 'Marcação' }}</span>
                    </p>
                </div>
            </div>

            <div v-if="nowLineTop !== null" class="smb-now-line" :style="{ top: `${HEADER_HEIGHT + nowLineTop}px` }">
                <span class="smb-now-dot"></span>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { getAppointmentColors, getBlockColors, getScheduleCssVars, findNextAppointmentId } from '~/utils/scheduleColors'
import { computeVisibleHours } from '~/utils/scheduleRange'
import type {
    Appointment,
    StaffBlock,
    StaffMember,
    WorkingHour,
} from '~/types/schedule'

const props = defineProps<{
    staffMembers: StaffMember[]
    appointments: Appointment[]
    blocks: StaffBlock[]
    workingHours: WorkingHour[]
    date: string
    slotIntervalMinutes: number
    isPro: boolean
    closedReason?: string | null
}>()

const emit = defineEmits<{
    'open-appointment': [appointment: Appointment]
    'open-block': [block: StaffBlock]
    'create-at': [payload: { staffId: number; time: string }]
}>()

// Compacto (como na buk): um dia de trabalho inteiro cabe no ecrã de um
// telemóvel grande sem fazer scroll.
// Mínimo compacto (como na buk). Se o dia couber no ecrã com folga, as
// linhas esticam até ocupar a altura toda; se não couber, fica no mínimo e
// faz-se scroll.
const MIN_PX_PER_MINUTE = 0.9
const MAX_PX_PER_MINUTE = 2.2
const rootRef = ref<HTMLElement | null>(null)
const availableHeight = ref(0)
let resizeObserver: ResizeObserver | undefined
const HEADER_HEIGHT = 48
const BOTTOM_PADDING = 14

// Só o horário útil do dia: o horário de trabalho dos colaboradores visíveis,
// alargado se houver marcações/bloqueios fora dele (bloqueios de dia
// inteiro, ex. férias, não contam - ver computeVisibleHours).
// Só conta colaboradores com coluna na agenda: ex. um colaborador
// arquivado com bloqueios até às 20h30 esticava a agenda com horas vazias.
const visibleHours = computed(() => {
    const visibleIds = new Set(props.staffMembers.map((staff) => staff.id))
    const isVisible = (item: { staff_member: number }) => visibleIds.has(item.staff_member)

    return computeVisibleHours(
        props.workingHours.filter(isVisible),
        [...props.appointments.filter(isVisible), ...props.blocks.filter(isVisible)],
    )
})
const startHour = computed(() => visibleHours.value.start)
const endHour = computed(() => visibleHours.value.end)
const pxPerMinute = computed(() => {
    const totalMinutes = Math.max(60, (endHour.value - startHour.value) * 60)
    const fit = (availableHeight.value - HEADER_HEIGHT - BOTTOM_PADDING - 4) / totalMinutes

    return Math.min(MAX_PX_PER_MINUTE, Math.max(MIN_PX_PER_MINUTE, fit))
})
const totalHeight = computed(() => (endHour.value - startHour.value) * 60 * pxPerMinute.value)
const slotHeightPx = computed(() => (props.slotIntervalMinutes > 0 ? props.slotIntervalMinutes : 30) * pxPerMinute.value)

const { palette } = useScheduleColors()
const blockColors = computed(() => getBlockColors(palette.value))
const scheduleCssVars = computed(() => getScheduleCssVars(palette.value))

const timeSlots = computed(() => {
    const slots: { minutes: number; label: string }[] = []
    const totalMinutes = (endHour.value - startHour.value) * 60
    const interval = props.slotIntervalMinutes > 0 ? props.slotIntervalMinutes : 30

    for (let minutes = 0; minutes <= totalMinutes; minutes += interval) {
        const hour = startHour.value + Math.floor(minutes / 60)
        const minute = minutes % 60

        slots.push({
            minutes,
            label: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
        })
    }

    return slots
})

const groupByStaff = <T extends { staff_member: number }>(items: T[]) => {
    const grouped: Record<number, T[]> = {}

    for (const item of items) {
        if (!grouped[item.staff_member]) {
            grouped[item.staff_member] = []
        }

        grouped[item.staff_member]!.push(item)
    }

    return grouped
}

const workingHoursByStaff = computed(() => groupByStaff(props.workingHours))
const blocksByStaff = computed(() => groupByStaff(props.blocks))
const appointmentsByStaff = computed(() => groupByStaff(props.appointments))

const nextAppointmentId = computed(() => findNextAppointmentId(props.appointments))

type LayoutItem = {
    key: string
    type: 'block' | 'appointment'
    start_at: string
    end_at: string
    source: StaffBlock | Appointment
    column: number
    columnCount: number
}

// Algoritmo de "sweep": agrupa eventos que se sobrepõem no tempo (mesmo
// colaborador) em clusters, e dentro de cada cluster atribui uma coluna a
// cada evento para ficarem lado-a-lado em vez de empilhados uns por cima
// dos outros (o que tornava alguns impossíveis de clicar).
const layoutStaffEvents = (blocksForStaff: StaffBlock[], appointmentsForStaff: Appointment[]): LayoutItem[] => {
    const raw = [
        ...blocksForStaff.map((block) => ({
            key: `block-${block.uuid}`,
            type: 'block' as const,
            source: block as StaffBlock | Appointment,
            start_at: block.start_at,
            end_at: block.end_at,
            startMinutes: minutesFromMidnight(block.start_at),
            endMinutes: minutesFromMidnight(block.end_at),
        })),
        ...appointmentsForStaff.map((appointment) => ({
            key: `appt-${appointment.uuid}`,
            type: 'appointment' as const,
            source: appointment as StaffBlock | Appointment,
            start_at: appointment.start_at,
            end_at: appointment.end_at,
            startMinutes: minutesFromMidnight(appointment.start_at),
            endMinutes: minutesFromMidnight(appointment.end_at),
        })),
    ].sort((a, b) => a.startMinutes - b.startMinutes || a.endMinutes - b.endMinutes)

    const result: LayoutItem[] = []
    let group: (typeof raw[number] & { column: number })[] = []
    let groupEnd = -Infinity
    let columnEnds: number[] = []

    const flushGroup = () => {
        if (!group.length) {
            return
        }

        const columnCount = Math.max(...group.map((item) => item.column)) + 1

        for (const item of group) {
            result.push({
                key: item.key,
                type: item.type,
                start_at: item.start_at,
                end_at: item.end_at,
                source: item.source,
                column: item.column,
                columnCount,
            })
        }

        group = []
    }

    for (const item of raw) {
        if (item.startMinutes >= groupEnd) {
            flushGroup()
            columnEnds = []
            groupEnd = -Infinity
        }

        let column = columnEnds.findIndex((end) => item.startMinutes >= end)

        if (column === -1) {
            column = columnEnds.length
        }

        columnEnds[column] = item.endMinutes
        groupEnd = Math.max(groupEnd, item.endMinutes)

        group.push({ ...item, column })
    }

    flushGroup()

    return result
}

// Bloqueios que ficam todos fora das horas visíveis não se desenham.
const isInsideVisibleHours = (block: StaffBlock) => {
    const start = new Date(block.start_at)
    const end = new Date(block.end_at)
    const dayStart = new Date(`${props.date}T00:00:00`)
    const startMinutes = start < dayStart ? 0 : minutesFromMidnight(block.start_at)
    const endMinutes = end.toDateString() !== start.toDateString() || start < dayStart
        ? 24 * 60
        : minutesFromMidnight(block.end_at)

    return endMinutes > startHour.value * 60 && startMinutes < endHour.value * 60
}

const layoutItemsByStaff = computed(() => {
    const map: Record<number, LayoutItem[]> = {}

    for (const staff of props.staffMembers) {
        map[staff.id] = layoutStaffEvents(
            (blocksByStaff.value[staff.id] || []).filter(isInsideVisibleHours),
            appointmentsByStaff.value[staff.id] || [],
        )
    }

    return map
})

const formatDateInput = (date: Date) => {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')

    return `${year}-${month}-${day}`
}

const now = ref(new Date())
let nowIntervalId: ReturnType<typeof setInterval> | undefined

onMounted(() => {
    if (rootRef.value) {
        availableHeight.value = rootRef.value.clientHeight
        resizeObserver = new ResizeObserver(() => {
            availableHeight.value = rootRef.value?.clientHeight || 0
        })
        resizeObserver.observe(rootRef.value)
    }

    nowIntervalId = setInterval(() => {
        now.value = new Date()
    }, 30000)
})

onBeforeUnmount(() => {
    resizeObserver?.disconnect()
    if (nowIntervalId) {
        clearInterval(nowIntervalId)
    }
})

const nowLineTop = computed(() => {
    if (props.date !== formatDateInput(now.value)) {
        return null
    }

    const minutes = now.value.getHours() * 60 + now.value.getMinutes() - startHour.value * 60

    if (minutes < 0 || minutes > (endHour.value - startHour.value) * 60) {
        return null
    }

    return minutes * pxPerMinute.value
})

const initials = (name: string) => {
    const words = name.trim().split(/\s+/).filter(Boolean)

    if (!words.length) {
        return 'TF'
    }

    return words
        .slice(0, 2)
        .map((word) => word.charAt(0))
        .join('')
        .toUpperCase()
}

const minutesFromMidnight = (iso: string) => {
    const date = new Date(iso)
    return date.getHours() * 60 + date.getMinutes()
}

const timeToMinutes = (time: string) => {
    const [hour = 0, minute = 0] = time.split(':').map(Number)
    return hour * 60 + minute
}

// Como na buk: o horário de trabalho (onde o cliente pode marcar) fica
// branco e o resto - fora do horário - fica às riscas cinzentas. Calcula,
// por colaborador, os intervalos (em minutos desde o topo da grelha) que
// ficam FORA do horário de trabalho.
const offHoursByStaff = computed(() => {
    const total = (endHour.value - startHour.value) * 60
    const offset = startHour.value * 60
    const map: Record<number, { start: number; end: number }[]> = {}

    for (const staff of props.staffMembers) {
        const working = (workingHoursByStaff.value[staff.id] || [])
            .map((wh) => ({
                start: Math.max(0, timeToMinutes(wh.start_time) - offset),
                end: Math.min(total, timeToMinutes(wh.end_time) - offset),
            }))
            .filter((range) => range.end > range.start)
            .sort((a, b) => a.start - b.start)

        const segments: { start: number; end: number }[] = []
        let cursor = 0

        for (const range of working) {
            if (range.start > cursor) {
                segments.push({ start: cursor, end: range.start })
            }
            cursor = Math.max(cursor, range.end)
        }

        if (cursor < total) {
            segments.push({ start: cursor, end: total })
        }

        map[staff.id] = segments
    }

    return map
})

const eventStyle = (
    startAt: string,
    endAt: string,
    colors: { backgroundColor: string; borderColor: string; textColor: string },
    column = 0,
    columnCount = 1,
) => {
    const startMinutes = minutesFromMidnight(startAt) - startHour.value * 60
    const endMinutes = minutesFromMidnight(endAt) - startHour.value * 60

    const clampedStart = Math.max(0, Math.min(startMinutes, (endHour.value - startHour.value) * 60))
    const clampedEnd = Math.max(clampedStart, Math.min(endMinutes, (endHour.value - startHour.value) * 60))

    const widthPercent = 100 / columnCount
    const leftPercent = widthPercent * column

    return {
        top: `${clampedStart * pxPerMinute.value}px`,
        height: `${Math.max(16, (clampedEnd - clampedStart) * pxPerMinute.value)}px`,
        left: `calc(${leftPercent}% + 3px)`,
        width: `calc(${widthPercent}% - 6px)`,
        background: colors.backgroundColor,
        borderColor: colors.borderColor,
        color: colors.textColor,
    }
}

// Clicar numa área vazia da coluna (não num evento já existente, por isso o
// listener usa `.self`) calcula a que hora corresponde essa posição e avisa
// o pai para abrir a modal de criar já com essa hora preenchida.
const handleColumnClick = (event: MouseEvent, staffId: number) => {
    const column = event.currentTarget as HTMLElement
    const rect = column.getBoundingClientRect()
    const offsetMinutes = (event.clientY - rect.top) / pxPerMinute.value

    const interval = props.slotIntervalMinutes > 0 ? props.slotIntervalMinutes : 30
    const maxMinutes = (endHour.value - startHour.value) * 60 - interval
    const roundedMinutes = Math.min(
        Math.max(0, Math.round(offsetMinutes / interval) * interval),
        Math.max(0, maxMinutes)
    )

    const hour = startHour.value + Math.floor(roundedMinutes / 60)
    const minute = roundedMinutes % 60
    const time = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`

    emit('create-at', { staffId, time })
}
</script>

<style scoped>
.smb-root {
    width: 100%;
    height: 100%;
    overflow: auto;
    overscroll-behavior: contain;
    -webkit-overflow-scrolling: touch;
    background: var(--tf-white);
}

.smb-grid {
    position: relative;
    display: grid;
    grid-template-rows: 48px auto;
    width: max-content;
    /* Espaço para a etiqueta da última hora (ex.: 19:00) aparecer inteira. */
    padding-bottom: 14px;
    min-width: 100%;
}

.smb-corner {
    position: sticky;
    top: 0;
    left: 0;
    z-index: 4;
    background: var(--tf-white);
    border-bottom: 1px solid var(--tf-border);
    border-right: 1px solid var(--tf-border);
    box-shadow: 2px 0 6px rgba(11, 11, 15, 0.08);
}

.smb-head {
    position: sticky;
    top: 0;
    z-index: 3;
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 120px;
    padding: 0 10px;
    background: var(--tf-white);
    border-bottom: 1px solid var(--tf-border);
    border-left: 1px solid var(--tf-border);
}

.smb-head-avatar {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    flex-shrink: 0;
    border-radius: 50%;
    background: var(--tf-black);
    color: var(--tf-accent);
    font-size: 10px;
    font-weight: 900;
    overflow: hidden;
}

.smb-head-avatar img {
    width: 100%;
    height: 100%;
    object-fit: cover;
}

.smb-head-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 13px;
    font-weight: 800;
}

.smb-time-axis {
    position: sticky;
    left: 0;
    z-index: 2;
    width: 52px;
    background: var(--tf-white);
    border-right: 1px solid var(--tf-border);
    box-shadow: 2px 0 6px rgba(11, 11, 15, 0.08);
}

.smb-time-label {
    position: absolute;
    transform: translateY(-50%);
    padding-right: 8px;
    width: 100%;
    text-align: right;
    font-family: var(--tf-mono);
    font-size: 9px;
    color: var(--tf-muted);
}

.smb-column {
    position: relative;
    min-width: 120px;
    border-left: 1px solid var(--tf-border);
    background-image: repeating-linear-gradient(
        to bottom,
        var(--tf-border) 0,
        var(--tf-border) 1px,
        transparent 1px,
        transparent var(--smb-slot-height, 42px)
    );
}

.smb-off-hours {
    position: absolute;
    left: 0;
    right: 0;
    background-image: repeating-linear-gradient(
        135deg,
        rgba(148, 163, 184, 0.35) 0,
        rgba(148, 163, 184, 0.35) 1px,
        transparent 1px,
        transparent 7px
    );
    background-color: rgba(241, 245, 249, 0.8);
    pointer-events: none;
}

.smb-closed-day {
    position: absolute;
    left: 0;
    right: 0;
    top: 0;
    background: rgba(100, 116, 139, 0.28);
    pointer-events: none;
}

.smb-event {
    position: absolute;
    overflow: hidden;
    padding: 3px 5px;
    border: 1px solid;
    border-radius: 6px;
    cursor: pointer;
}

/* Próxima marcação: barra lima à esquerda (o fundo fica preto). */
.smb-event.is-next {
    border-width: 2px;
    box-shadow: inset 4px 0 0 var(--tf-next-color, #d7ff3e);
    padding-left: 8px;
}

/* Bloqueio: riscas horizontais para se distinguir logo de uma marcação. */
.smb-event.is-block {
    background-image: repeating-linear-gradient(
        180deg,
        var(--tf-block-stripe, rgba(239, 68, 68, 0.22)) 0,
        var(--tf-block-stripe, rgba(239, 68, 68, 0.22)) 2px,
        transparent 2px,
        transparent 8px
    ) !important;
}

.smb-event-line {
    margin: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 11px;
    line-height: 1.3;
}

.smb-event-line strong {
    font-weight: 800;
}

.smb-event-line span {
    font-weight: 600;
    opacity: 0.8;
}

.smb-now-line {
    position: absolute;
    left: 0;
    right: 0;
    z-index: 6;
    height: 0;
    border-top: 2px solid #ff5c35;
    pointer-events: none;
}

.smb-now-dot {
    position: absolute;
    top: -4px;
    left: 46px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #ff5c35;
}
</style>
