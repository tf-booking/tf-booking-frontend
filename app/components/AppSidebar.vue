<template>
    <aside class="sidebar">
        <div class="s-topbar">
            <NuxtLink to="/dashboard" class="s-brand" @click="closeMobileMenu">
                klenda<span class="s-brand-dot">.</span>
            </NuxtLink>

            <div class="s-topbar-actions">
                <NuxtLink
                    v-if="showUpgradeBadge"
                    to="/account?tab=plano"
                    class="s-upgrade-mobile-tag"
                >
                    Pro
                </NuxtLink>

                <NotificationBell />

                <button
                    ref="mobileMenuToggle"
                    class="s-menu-toggle"
                    type="button"
                    :aria-expanded="isMobileMenuOpen"
                    aria-label="Abrir menu"
                    @click="toggleMobileMenu"
                >
                    ...
                </button>
            </div>
        </div>

        <div ref="mobileMenuPanel" class="s-panel" :class="{ open: isMobileMenuOpen }">
            <div class="s-menu-label">Menu</div>

            <nav class="s-nav">
                <NuxtLink
                    v-for="item in items"
                    :key="item.to"
                    :to="item.to"
                    class="s-link"
                    :class="{ active: isActive(item.to) }"
                    @click="closeMobileMenu"
                >
                    <span class="s-dot"></span>
                    {{ item.label }}
                </NuxtLink>
            </nav>

            <div class="s-bottom">
                <NuxtLink
                    v-if="showUpgradeBadge"
                    to="/account?tab=plano"
                    class="s-upgrade-pill"
                >
                    <span class="s-upgrade-pill-tag">PRO</span>
                    Atualizar plano
                </NuxtLink>

                <div
                    class="s-user"
                    :class="{ active: isActive('/account') }"
                    role="button"
                    tabindex="0"
                    title="A minha conta"
                    @click="goToAccount"
                    @keydown.enter="goToAccount"
                    @keydown.space.prevent="goToAccount"
                >
                    <span class="s-avatar">
                        <img
                            v-if="showOwnerAvatar"
                            :src="ownerAvatarUrl"
                            :style="{ objectPosition: ownerAvatarPosition }"
                            alt=""
                        />
                        <template v-else>{{ businessInitials }}</template>
                    </span>

                    <div class="s-user-info">
                        <div class="s-user-name">Conta</div>
                        <div class="s-user-plan">{{ businessName }}</div>
                    </div>

                    <button class="s-logout" type="button" title="Sair" @click.stop="handleLogout">
                        Sair
                    </button>
                </div>
            </div>
        </div>
    </aside>
</template>

<script setup lang="ts">
const route = useRoute()
const { logout } = useAuth()
const { currentBusiness, loadCurrentBusiness } = useCurrentBusiness()
const { startPolling, stopPolling } = useNotifications()
const { ownAvatarUrl: ownerAvatarUrl, ownAvatarPosition: ownerAvatarPosition, loadOwnAvatar } = useOwnAvatar()

const activeMobilePanel = useState<'notifications' | 'sidebar-menu' | null>('active-mobile-panel', () => null)
const isMobileMenuOpen = computed(() => activeMobilePanel.value === 'sidebar-menu')
const mobileMenuToggle = ref<HTMLElement | null>(null)
const mobileMenuPanel = ref<HTMLElement | null>(null)

const ownerOrManagerItems = [
    { label: 'Painel', to: '/dashboard' },
    { label: 'Agenda', to: '/schedule' },
    { label: 'Clientes', to: '/customers' },
    { label: 'Serviços', to: '/services' },
    { label: 'Equipa', to: '/staff' },
    { label: 'Estatísticas', to: '/statistics', ownerOnly: true },
    { label: 'Campanhas', to: '/campaigns', ownerOnly: true },
    { label: 'Apoio', to: '/support' },
    { label: 'Definições', to: '/business-settings' },
]

const staffItems = [
    { label: 'Painel', to: '/dashboard' },
    { label: 'A minha agenda', to: '/schedule' },
]

const isStaffOnly = computed(() => currentBusiness.value?.role === 'staff')

const showUpgradeBadge = computed(() => {
    const business = currentBusiness.value

    if (!business || isStaffOnly.value) {
        return false
    }

    return business.business_plan !== 'pro'
})

const items = computed(() => {
    if (isStaffOnly.value) {
        return staffItems
    }

    const isOwner = currentBusiness.value?.role === 'owner'

    return ownerOrManagerItems.filter((item) => !item.ownerOnly || isOwner)
})

const isActive = (to: string) => route.path === to || route.path.startsWith(`${to}/`)

const businessName = computed(() => currentBusiness.value?.business_name || 'Klenda')

const businessInitials = computed(() => {
    const words = businessName.value.trim().split(/\s+/).filter(Boolean)

    if (!words.length) {
        return 'K'
    }

    return words
        .slice(0, 2)
        .map((word) => word.charAt(0))
        .join('')
        .toUpperCase()
})

const isPro = computed(() => currentBusiness.value?.business_plan === 'pro')
const showOwnerAvatar = computed(() => isPro.value && Boolean(ownerAvatarUrl.value))

watch(
    () => currentBusiness.value?.business_uuid,
    (businessUuid) => {
        loadOwnAvatar(businessUuid)
    },
    { immediate: true }
)

// Com o menu ou as notificações abertos (telemóvel), a página de trás não
// pode fazer scroll - só o próprio painel.
// iPhones mais antigos ignoram overflow:hidden no body: aí, arrastar o dedo
// fora do painel (ou num painel já no fim) também é travado.
const blockBackgroundTouch = (event: TouchEvent) => {
    const target = event.target as HTMLElement | null

    if (target?.closest('.s-panel, .nb-list')) {
        return
    }

    event.preventDefault()
}

const setPanelScrollLock = (locked: boolean) => {
    if (typeof document === 'undefined') {
        return
    }

    document.documentElement.classList.toggle('tf-panel-open', locked)

    if (locked) {
        document.addEventListener('touchmove', blockBackgroundTouch, { passive: false })
    } else {
        document.removeEventListener('touchmove', blockBackgroundTouch)
    }
}

watch(activeMobilePanel, (panel) => {
    setPanelScrollLock(Boolean(panel))
})

onBeforeUnmount(() => {
    setPanelScrollLock(false)
})

const closeMobileMenu = () => {
    if (activeMobilePanel.value === 'sidebar-menu') {
        activeMobilePanel.value = null
    }
}

const toggleMobileMenu = () => {
    activeMobilePanel.value = isMobileMenuOpen.value ? null : 'sidebar-menu'
}

const isTargetInside = (element: HTMLElement | null, target: EventTarget | null) => {
    return Boolean(element && target instanceof Node && element.contains(target))
}

const handleOutsidePointerDown = (event: PointerEvent) => {
    if (!isMobileMenuOpen.value) {
        return
    }

    if (
        isTargetInside(mobileMenuToggle.value, event.target)
        || isTargetInside(mobileMenuPanel.value, event.target)
    ) {
        return
    }

    closeMobileMenu()
}

const goToAccount = () => {
    closeMobileMenu()
    navigateTo('/account')
}

const handleLogout = () => {
    closeMobileMenu()
    logout()
}

onMounted(() => {
    document.addEventListener('pointerdown', handleOutsidePointerDown)
    loadCurrentBusiness()
    startPolling()
})

onBeforeUnmount(() => {
    document.removeEventListener('pointerdown', handleOutsidePointerDown)
    stopPolling()
})

watch(
    () => route.path,
    () => {
        closeMobileMenu()
    }
)
</script>

<style>
/* Menu/notificações abertos no telemóvel: bloqueia o scroll da página de
   trás (incluindo o "elástico" do iPhone). */
@media (max-width: 900px) {
    html.tf-panel-open,
    html.tf-panel-open body {
        overflow: hidden;
        overscroll-behavior: none;
    }
}
</style>

<style scoped>
.sidebar {
    position: sticky;
    top: 0;
    align-self: flex-start;
    display: flex;
    flex-direction: column;
    width: 236px;
    height: 100vh;
    padding: 28px 18px;
    background: var(--tf-black);
    color: #fff;
    overflow-y: auto;
}

.s-topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
}

.s-brand {
    display: flex;
    align-items: baseline;
    min-width: 0;
    padding: 0 8px 26px;
    font-weight: 900;
    font-size: 24px;
    letter-spacing: -0.02em;
}

.s-brand-dot {
    color: var(--tf-accent);
}

.s-topbar-actions {
    display: flex;
    align-items: center;
    gap: 10px;
}

.s-upgrade-mobile-tag {
    display: none;
}

.s-upgrade-pill {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    margin-bottom: 8px;
    padding: 12px 14px;
    border: 0;
    border-radius: 14px;
    background: var(--tf-accent);
    color: var(--tf-black);
    font-family: var(--tf-sans);
    font-size: 13px;
    font-weight: 800;
    white-space: nowrap;
    cursor: pointer;
    transition: transform 0.15s ease, box-shadow 0.15s ease;
}

.s-upgrade-pill:hover {
    transform: translateY(-1px);
    box-shadow: 0 10px 20px -10px rgba(215, 255, 62, 0.5);
}

.s-upgrade-pill-tag {
    display: inline-flex;
    align-items: center;
    padding: 3px 8px;
    border-radius: 999px;
    background: var(--tf-black);
    color: var(--tf-accent);
    font-family: var(--tf-mono);
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.1em;
}

.s-menu-toggle {
    display: none;
}

.s-panel {
    display: flex;
    flex: 1;
    min-height: 0;
    flex-direction: column;
}

.s-menu-label {
    padding: 0 8px 12px;
    font-family: var(--tf-mono);
    font-size: 10px;
    letter-spacing: 0.2em;
    text-transform: uppercase;
    color: #615d55;
}

.s-nav {
    display: flex;
    flex-direction: column;
    gap: 5px;
}

.s-link {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 14px;
    border-radius: 12px;
    color: #b7b3aa;
    font-weight: 600;
    font-size: 14px;
    cursor: pointer;
    transition: background 0.15s ease, color 0.15s ease;
}

.s-link:hover {
    color: #fff;
    background: #17171d;
}

.s-dot {
    width: 7px;
    height: 7px;
    border-radius: 2px;
    background: #3a382f;
    transition: background 0.15s ease;
}

.s-link.active {
    background: var(--tf-accent);
    color: var(--tf-black);
    font-weight: 700;
}

.s-link.active .s-dot {
    background: var(--tf-black);
}

.s-bottom {
    display: flex;
    flex-direction: column;
    margin-top: auto;
}

.s-user {
    display: flex;
    align-items: center;
    gap: 11px;
    padding: 14px;
    border-radius: 16px;
    background: #17171d;
    cursor: pointer;
    transition: background 0.15s ease, box-shadow 0.15s ease;
}

.s-user:hover {
    background: #1f1f27;
}

.s-user.active {
    box-shadow: inset 0 0 0 1px var(--tf-accent);
}

.s-avatar {
    display: grid;
    place-items: center;
    width: 38px;
    height: 38px;
    flex-shrink: 0;
    border-radius: 50%;
    background: #2a2a32;
    color: var(--tf-accent);
    font-weight: 800;
    font-size: 14px;
    overflow: hidden;
}

.s-avatar img {
    width: 100%;
    height: 100%;
    object-fit: cover;
}

.s-user-info {
    line-height: 1.3;
    min-width: 0;
}

.s-user-name {
    font-weight: 700;
    font-size: 13px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.s-user-plan {
    font-family: var(--tf-mono);
    font-size: 10px;
    color: #77736a;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.s-logout {
    margin-left: auto;
    min-height: 30px;
    flex-shrink: 0;
    border: 0;
    border-radius: 999px;
    background: #2a2a32;
    color: #b7b3aa;
    padding: 0 12px;
    font-family: var(--tf-sans);
    font-size: 12px;
    font-weight: 800;
    cursor: pointer;
    transition: background 0.15s ease, color 0.15s ease;
}

.s-logout:hover {
    background: var(--tf-accent);
    color: var(--tf-black);
}

@media (max-width: 900px) {
    .sidebar {
        position: sticky;
        top: 0;
        z-index: 260;
        width: 100%;
        height: auto;
        min-height: 62px;
        padding: 10px 14px;
        overflow: visible;
    }

    .s-brand {
        padding: 0;
        font-size: 20px;
    }

    .s-menu-toggle {
        display: grid;
        place-items: center;
        width: 42px;
        height: 42px;
        border: 1px solid #2f2f37;
        border-radius: 50%;
        background: #17171d;
        color: var(--tf-accent);
        font-size: 17px;
        font-weight: 900;
        line-height: 1;
        cursor: pointer;
    }

    .s-upgrade-mobile-tag {
        display: inline-flex;
        align-items: center;
        margin-right: 10px;
        padding: 5px 11px;
        border: 0;
        border-radius: 999px;
        background: var(--tf-accent);
        color: var(--tf-black);
        font-family: var(--tf-mono);
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        cursor: pointer;
    }

    .s-upgrade-pill {
        display: none;
    }

    .s-panel {
        position: absolute;
        top: calc(100% + 8px);
        right: 12px;
        left: 12px;
        display: none;
        max-height: calc(100svh - 84px);
        padding: 14px;
        border: 1px solid #24242b;
        border-radius: 20px;
        background: var(--tf-black);
        box-shadow: 0 24px 60px -28px rgba(0, 0, 0, 0.8);
        overflow-y: auto;
        overscroll-behavior: contain;
        -webkit-overflow-scrolling: touch;
    }

    .s-panel.open {
        display: flex;
    }

    .s-menu-label {
        padding: 0 4px 12px;
    }

    .s-nav {
        gap: 7px;
    }

    .s-link {
        min-height: 46px;
        padding: 0 14px;
        font-size: 15px;
    }

    .s-bottom {
        margin-top: 14px;
    }
}
</style>
