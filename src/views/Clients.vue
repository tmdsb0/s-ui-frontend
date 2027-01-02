
<template>
  <ClientModal 
    :id="modal.id"
    v-model="modal.visible"
    :visible="modal.visible"
    :groups="groups"
    :inbound-tags="inboundTags"
    @close="closeModal"
  />
  <ClientAddBulk 
    v-model="addBulkModal"
    :visible="addBulkModal"
    :groups="groups"
    :inbound-tags="inboundTags"
    @close="closeAddBulk"
  />
  <ClientEditBulk 
    v-model="editBulkModal"
    :visible="editBulkModal"
    :inbound-tags="inboundTags"
    :clients="clients"
    @close="closeEditBulk"
  />
  <QrCode
    :id="qrcode.id"
    v-model="qrcode.visible"
    :visible="qrcode.visible"
    @close="closeQrCode"
  />
  <Stats
    v-model="stats.visible"
    :visible="stats.visible"
    :resource="stats.resource"
    :tag="stats.tag"
    @close="closeStats"
  />
  <Sessions
    v-model="sessions.visible"
    :visible="sessions.visible"
    resource="user"
    :tag="sessions.tag"
    @close="closeSessions"
  />
  <v-dialog
    v-model="resetTrafficModal"
    width="auto"
  >
    <v-card
      rounded="lg"
      :title="$t('actions.resetTraffic')"
    >
      <v-divider />
      <v-card-text>{{ $t('confirm') }}</v-card-text>
      <v-card-actions>
        <v-btn
          color="error"
          variant="outlined"
          :loading="resetTrafficLoading"
          @click="resetTraffic"
        >
          {{ $t('yes') }}
        </v-btn>
        <v-btn
          color="success"
          variant="outlined"
          @click="resetTrafficModal = false"
        >
          {{ $t('no') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
  <v-row
    justify="center"
    align="center"
  >
    <v-col cols="auto">
      <v-btn
        color="primary"
        @click="showModal(0)"
      >
        {{ $t('actions.add') }}
      </v-btn>
    </v-col>
    <v-col cols="auto">
      <v-menu
        v-model="actionMenu"
        :close-on-content-click="false"
        location="bottom center"
      >
        <template #activator="{ props }">
          <v-btn
            :aria-label="$t('a11y.tools')"
            v-bind="props"
            hide-details
            variant="text"
            icon
          >
            <v-icon
              icon="mdi-tools"
              color="primary"
            />
          </v-btn>
        </template>
        <v-list
          density="compact"
          nav
        >
          <v-list-item
            link
            @click="addBulk"
          >
            <template #prepend>
              <v-icon icon="mdi-account-multiple-plus" />
            </template>
            <v-list-item-title>{{ $t('actions.addbulk') }}</v-list-item-title>
          </v-list-item>
          <v-list-item
            link
            @click="editBulk"
          >
            <template #prepend>
              <v-icon icon="mdi-account-multiple-check" />
            </template>
            <v-list-item-title>{{ $t('actions.editbulk') }}</v-list-item-title>
          </v-list-item>
          <v-list-item
            link
            @click="confirmResetTraffic"
          >
            <template #prepend>
              <v-icon icon="mdi-restore" />
            </template>
            <v-list-item-title>{{ $t('actions.resetTraffic') }}</v-list-item-title>
          </v-list-item>
        </v-list>
      </v-menu>
    </v-col>
    <v-col cols="auto">
      <v-menu
        v-model="filterMenu"
        :close-on-content-click="false"
        location="bottom center"
      >
        <template #activator="{ props }">
          <v-btn
            :aria-label="$t('a11y.filter')"
            v-bind="props"
            hide-details
            variant="text"
            icon
          >
            <v-icon
              :icon="filterSettings.enabled ? 'mdi-filter-check-outline' : 'mdi-filter-menu-outline'"
              :color="filterSettings.enabled ? 'primary' : ''"
            />
          </v-btn>
        </template>
        <v-card>
          <v-container>
            <v-row>
              <v-col>
                <v-select
                  v-model="filterSettings.state"
                  variant="underlined"
                  density="compact"
                  :label="$t('type')"
                  :items="filterItems"
                />
              </v-col>
            </v-row>
            <v-row>
              <v-col>
                <v-select
                  v-model="filterSettings.group"
                  variant="underlined"
                  density="compact"
                  :label="$t('client.group')"
                  :items="[ {title: $t('all'), value: '-'}, ...groups.map(g => ({ title: g.length>0 ? g : $t('none'), value: g}))]"
                />
              </v-col>
            </v-row>
            <v-row>
              <v-col>
                <v-text-field
                  v-model="filterSettings.text"
                  variant="underlined"
                  density="compact"
                  :label="$t('client.name')"
                />
              </v-col>
            </v-row>
          </v-container>
          <v-card-actions>
            <v-card-actions>
              <v-spacer />
              <v-btn
                color="primary"
                variant="outlined"
                @click="clearFilter"
              >
                {{ $t('actions.del') }}
              </v-btn>
              <v-btn
                color="primary"
                variant="tonal"
                @click="doFilter"
              >
                {{ $t('actions.update') }}
              </v-btn>
            </v-card-actions>
          </v-card-actions>
        </v-card>
      </v-menu>
    </v-col>
  </v-row>
  <v-row>
    <v-col cols="12">
      <v-data-table
        :headers="headers"
        :items="filterSettings.enabled ? filterSettings.filteredClients : clients"
        :hide-default-footer="filterSettings.enabled ? filterSettings.filteredClients.length<=10 : clients.length<=10"
        :items-per-page="itemPerPage"
        hide-no-data
        fixed-header
        item-value="name"
        :mobile="smAndDown"
        mobile-breakpoint="sm"
        width="100%"
        class="elevation-3 rounded"
        @update:items-per-page="setItemPerPage($event)"
      >
        <template #item.enable="{ item }">
          <v-switch
            :model-value="item.enable"
            :loading="toggling[item.id]"
            :disabled="toggling[item.id]"
            color="success"
            density="compact"
            hide-details
            @update:model-value="(val:any) => toggleEnable(item, !!val)"
          />
        </template>
        <template #item.inbounds="{ item }">
          <span>
            <v-tooltip
              v-if="item.inbounds?.length != 0"
              activator="parent"
              dir="ltr"
              location="start"
            >
              <span
                v-for="i in item.inbounds"
                :key="i"
              >{{ inbounds.find(inb => inb.id == i)?.tag }}<br></span>
            </v-tooltip>
            {{ item.inbounds?.length }}
          </span>
        </template>
        <template #item.exit="{ item }">
          <div class="text-start">
            <v-tooltip
              v-if="clientExitValue(item.name)"
              activator="parent"
              location="top"
              :text="clientExitValue(item.name)"
            />
            <span :class="{ 'text-error': clientExitOffline[item.name] || clientNoAvailable(item.name) }">{{ clientExitLabel(item.name) }}</span>
            <v-chip
              v-if="clientNoAvailable(item.name)"
              size="small"
              variant="flat"
              color="error"
              class="ml-1"
            >
              {{ $t('freeNode.noAvailableExit') }}
            </v-chip>
            <v-chip
              v-else-if="clientExitOffline[item.name]"
              size="small"
              variant="flat"
              color="error"
              class="ml-1"
            >
              {{ $t('freeNode.exitOffline') }}
            </v-chip>
            <v-chip
              v-else-if="clientExitHealth(item.name)"
              size="small"
              variant="flat"
              :color="healthDisplay(clientExitHealth(item.name)).color"
              class="ml-1"
            >
              <v-progress-circular
                v-if="healthDisplay(clientExitHealth(item.name)).spinning"
                indeterminate
                size="12"
                width="2"
                class="mr-1"
              />
              {{ $t(healthDisplay(clientExitHealth(item.name)).labelKey) }}
              <template v-if="clientConnecting(item.name)?.elapsedText">
                · {{ $t('freeNode.healthConnectingElapsed', { duration: clientConnecting(item.name)?.elapsedText }) }}
              </template>
              <template v-else-if="clientExitHealth(item.name)?.exitIp">
                · {{ clientExitHealth(item.name)?.exitIp }}
              </template>
            </v-chip>
            <div
              v-if="clientConnecting(item.name)"
              class="text-caption text-warning"
            >
              {{ $t(clientConnecting(item.name)?.hintLabelKey ?? '', { duration: clientConnecting(item.name)?.remainingText }) }}{{ clientConnecting(item.name)?.failoverError ? `：${clientConnecting(item.name)?.failoverError}` : '' }}
            </div>
            <div
              v-if="clientNoAvailableReason(item.name)"
              class="text-caption text-error"
            >
              {{ clientNoAvailableReason(item.name) }}
            </div>
            <div
              v-if="clientExitHealthDetail(item.name)"
              class="text-caption"
              :class="{
                'text-medium-emphasis': clientExitHealthDetail(item.name)?.tone === 'muted',
                'text-warning': clientExitHealthDetail(item.name)?.tone === 'warning',
                'text-error': clientExitHealthDetail(item.name)?.tone === 'error',
              }"
            >
              <template v-if="clientExitHealthDetail(item.name)?.tone === 'muted'">
                {{ $t(clientExitHealthDetail(item.name)?.labelKey ?? '') }}
              </template>
              <template v-else>
                {{ clientExitHealthDetail(item.name)?.text }}
              </template>
            </div>
            <div
              v-if="clientCurrentLabel(item.name)"
              class="text-caption text-medium-emphasis"
            >
              {{ $t('freeNode.currentExit') }}: {{ clientCurrentLabel(item.name) }}
            </div>
            <div
              v-if="clientLastSwitchText(item.name)"
              class="text-caption text-warning"
            >
              {{ clientLastSwitchText(item.name) }}
            </div>
          </div>
        </template>
        <template #item.volume="{ item }">
          <div
            v-tooltip:top="'↓' + HumanReadable.sizeFormat(item.down) + ' - ' + HumanReadable.sizeFormat(item.up) + '↑'"
            class="text-start"
          >
            <v-chip
              size="small"
              :color="item.volume==0 ? 'success' : item.volume<=(item.up + item.down)? 'error': ''"
              label
            >
              {{ HumanReadable.sizeFormat(item.up + item.down) + ' / ' + (item.volume == 0 ? $t('unlimited') : HumanReadable.sizeFormat(item.volume)) }}
            </v-chip>
          </div>
          <v-progress-linear
            v-if="item.volume>0"
            :model-value="percent(item)"
            :color="percentColor(item)"
            bottom
          />
        </template>
        <template #item.expiry="{ item }">
          <div class="text-start">
            <v-tooltip
              v-if="item.expiry>0"
              activator="parent"
              location="top"
              :text="new Date(item.expiry * 1000).toLocaleString(locale)"
            />
            <v-chip
              size="small"
              :color="item.expiry==0 ? 'success' : item.expiry<=Date.now()/1000? 'error': ''"
              label
            >
              {{ HumanReadable.remainedDays(item.expiry) }}
            </v-chip>
          </div>
        </template>
        <template #item.online="{ item }">
          <div class="text-start">
            <template v-if="isOnline(item.name).value">
              <v-chip
                density="comfortable"
                size="small"
                color="success"
                variant="flat"
                link
                @click="showSessions(item.name)"
              >
                {{ $t('online') }}
                <v-tooltip
                  activator="parent"
                  location="top"
                  :text="$t('sessions.title')"
                />
              </v-chip>
            </template>
            <template v-else>
              -
            </template>
          </div>
        </template>
        <template #item.createdAt="{ item }">
          <div class="text-start">
            <template v-if="item.createdAt>0">
              <v-tooltip
                activator="parent"
                location="top"
                :text="new Date(item.createdAt * 1000).toLocaleString(locale)"
              />
              {{ new Date(item.createdAt * 1000).toLocaleDateString(locale) }}
            </template>
            <template v-else>
              -
            </template>
          </div>
        </template>
        <template #item.onlineAt="{ item }">
          <div class="text-start">
            <template v-if="item.onlineAt>0">
              <v-tooltip
                activator="parent"
                location="top"
                :text="new Date(item.onlineAt * 1000).toLocaleString(locale)"
              />
              {{ new Date(item.onlineAt * 1000).toLocaleString(locale) }}
            </template>
            <template v-else>
              -
            </template>
          </div>
        </template>
        <template #item.actions="{ item }">
          <v-icon
            :aria-label="$t('actions.edit')"
            class="me-2"
            @click="showModal(item.id)"
          >
            mdi-pencil
          </v-icon>
          <v-menu
            v-model="delOverlay[clients.findIndex(c => c.id == item.id)]"
            :close-on-content-click="false"
            location="top center"
          >
            <template #activator="{ props }">
              <v-icon
                :aria-label="$t('actions.del')"
                class="me-2"
                color="error"
                v-bind="props"
              >
                mdi-delete
              </v-icon>
            </template>
            <v-card
              :title="$t('actions.del')"
              rounded="lg"
            >
              <v-divider />
              <v-card-text>{{ $t('confirm') }}</v-card-text>
              <v-card-actions>
                <v-btn
                  color="error"
                  variant="outlined"
                  @click="delClient(item.id)"
                >
                  {{ $t('yes') }}
                </v-btn>
                <v-btn
                  color="success"
                  variant="outlined"
                  @click="delOverlay[clients.findIndex(c => c.id == item.id)] = false"
                >
                  {{ $t('no') }}
                </v-btn>
              </v-card-actions>
            </v-card>
          </v-menu>
          <v-icon
            :aria-label="$t('a11y.qrCode')"
            class="me-2"
            @click="showQrCode(item.id)"
          >
            mdi-qrcode
          </v-icon>
          <v-icon
            v-if="Data().enableTraffic"
            :aria-label="$t('stats.graphTitle')"
            icon="mdi-chart-line"
            @click="showStats(item.name)"
          >
            <v-tooltip
              activator="parent"
              location="top"
              :text="$t('stats.graphTitle')"
            />
          </v-icon>
        </template>
      </v-data-table>
    </v-col>
  </v-row>
</template>
<script lang="ts" setup>
import Data from '@/store/modules/data'
import ClientModal from '@/layouts/modals/Client.vue'
import ClientAddBulk from '@/layouts/modals/ClientAddBulk.vue'
import ClientEditBulk from '@/layouts/modals/ClientEditBulk.vue'
import QrCode from '@/layouts/modals/QrCode.vue'
import Stats from '@/layouts/modals/Stats.vue'
import Sessions from '@/layouts/modals/Sessions.vue'
import { Client } from '@/types/clients'
import { Inbound } from '@/types/inbounds'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { HumanReadable } from '@/plugins/utils'
import { clientExitNodeValue, parseClientExit, type ExitPoolNode } from '@/plugins/exitSelection'
import {
  connectingDisplay,
  healthDetailDisplay,
  healthDisplay,
  mergeClientExitHealth,
  type NodeHealth,
  type NodeHealthRaw,
} from '@/plugins/exitHealth'
import {
  parseClientExitStatuses,
  switchReasonLabelKey,
  type ClientExitStatus,
} from '@/plugins/clientExitStatus'
import { i18n, locale } from '@/locales'
import { useDisplay } from 'vuetify'
import HttpUtils from '@/plugins/httputil'

const { smAndDown } = useDisplay()

// A client as it comes back from the panel: saved, so it carries the id and
// the timestamps that only a client built in the browser is still without.
type ClientRow = Client & {
  id: number
  createdAt: number
  onlineAt: number
}

const clients = computed((): ClientRow[] => {
  return <ClientRow[]> Data().clients
})

const isOnline = (cname: string) => computed(() => {
  return Data().onlines?.user?.includes(cname) ?? false
})

const inbounds = computed((): Inbound[] => {
  return Data().inbounds?? []
})

// Only the inbound types that declare users are in the union, but any inbound
// can carry one, so the field is read through a shape that only says that.
const inboundTags = computed((): { title: string, value: number }[] => {
  if (!inbounds.value) return []
  return inbounds.value?.filter(i => i.tag != "" && (i as { users?: unknown }).users).map(i => { return { title: i.tag, value: i.id } })
})

const groups = computed((): string[] => {
  if (!clients.value) return []
  if (filterSettings?.value.enabled) return Array.from(new Set(filterSettings.value.filteredClients?.map(c => c.group)))
  return Array.from(new Set(clients.value?.map(c => c.group)))
})

const actionMenu = ref(false)
const filterMenu = ref(false)
const filterSettings = ref({
  enabled: false,
  state: '',
  group: '-',
  text: '',
  filteredClients: <ClientRow[]>[]
})

const filterItems = [
  { title: i18n.global.t('none'), value: '' },
  { title: i18n.global.t('disable'), value: 'disable' },
  { title: i18n.global.t('date.expired'), value: 'expired' },
  { title: i18n.global.t('online'), value: 'online' },
]

const headers = [
  { title: i18n.global.t('client.name'), key: 'name' },
  { title: i18n.global.t('enable'), key: 'enable' },
  { title: i18n.global.t('client.desc'), key: 'desc' },
  { title: i18n.global.t('client.group'), key: 'group' },
  { title: i18n.global.t('pages.inbounds'), key: 'inbounds', width: 10 },
  // Not a client field: the mapping lives behind api/getClientExits, so
  // there is nothing on the row to sort by.
  { title: i18n.global.t('freeNode.exitLabel'), key: 'exit', sortable: false },
  { title: i18n.global.t('actions.action'), key: 'actions', sortable: false },
  // Sorted by what was used, not by the quota: with unlimited clients every
  // volume is 0 and the column did not sort at all (#1277).
  { title: i18n.global.t('stats.volume'), key: 'volume', sortRaw: (a: Client, b: Client) => (a.up + a.down) - (b.up + b.down) },
  { title: i18n.global.t('date.expiry'), key: 'expiry' },
  { title: i18n.global.t('online'), key: 'online' },
  { title: i18n.global.t('date.created'), key: 'createdAt' },
  { title: i18n.global.t('date.lastOnline'), key: 'onlineAt' },
  { key: 'data-table-group', width: 0 },
]

// Per-client exits, keyed by client name, from api/getClientExits. Until
// that load lands (or if it fails) the column shows '-' rather than
// claiming every client follows its inbound. Pool nodes are only read to
// put a country next to a pinned node's IP.
interface ClientExitsReply {
  exits: Record<string, string>
  offline: Record<string, boolean>
  // Per-client exit health, and the reason for an offline exit, when the
  // backend reports them. Absent on older backends: the pool node's own
  // health is used instead, and failing that the state shows unknown.
  health?: Record<string, NodeHealthRaw>
  error?: Record<string, string> | string
  errors?: Record<string, string>
  // Node actually serving each client and its last automatic
  // failover, when the backend reports them (parallel maps keyed by
  // client name, like exits/offline/health). Absent on older
  // backends; parsed tolerantly by parseClientExitStatuses.
  current?: Record<string, unknown>
  last_switch?: Record<string, unknown>
  // False when a pin names an object that is not there: that
  // client's traffic is rejected until it appears.
  exit_exists?: Record<string, boolean>
}
interface VpnGatePoolReply {
  nodes?: ExitPoolNode[]
  selected?: ExitPoolNode[]
}
const clientExits = ref<Record<string, string>>({})
const clientExitOffline = ref<Record<string, boolean>>({})
const clientExitHealthRaw = ref<Record<string, NodeHealthRaw>>({})
const clientExitErrors = ref<Record<string, string>>({})
const clientExitsLoaded = ref(false)
const clientExitStatuses = ref<Record<string, ClientExitStatus>>({})
const clientExitExists = ref<Record<string, boolean>>({})
const exitNodeCountries = ref<Record<string, string>>({})
const exitNodeHealth = ref<Record<string, NodeHealthRaw | undefined>>({})

const loadClientExits = async () => {
  const [exitsMsg, poolMsg] = await Promise.all([
    HttpUtils.get<ClientExitsReply>('api/getClientExits'),
    HttpUtils.get<VpnGatePoolReply>('api/getVpnGatePool'),
  ])
  if (exitsMsg.success && exitsMsg.obj) {
    clientExits.value = exitsMsg.obj.exits ?? {}
    clientExitOffline.value = exitsMsg.obj.offline ?? {}
    clientExitHealthRaw.value = exitsMsg.obj.health ?? {}
    clientExitErrors.value = {
      ...(typeof exitsMsg.obj.error === 'object' ? exitsMsg.obj.error : {}),
      ...(exitsMsg.obj.errors ?? {}),
    }
    clientExitStatuses.value = parseClientExitStatuses(exitsMsg.obj)
    clientExitExists.value = exitsMsg.obj.exit_exists ?? {}
    clientExitsLoaded.value = true
  }
  if (poolMsg.success && poolMsg.obj) {
    const nodes = [...(poolMsg.obj.nodes ?? []), ...(poolMsg.obj.selected ?? [])]
    exitNodeCountries.value = Object.fromEntries(
      nodes
        .filter(n => n.hostname && n.ip)
        .map(n => [clientExitNodeValue(n), n.country_long || n.country_short || '']),
    )
    exitNodeHealth.value = Object.fromEntries(
      nodes
        .filter(n => n.hostname && n.ip)
        .map(n => [clientExitNodeValue(n), n.health]),
    )
  }
}

onMounted(loadClientExits)

const clientExitValue = (name: string): string => clientExits.value[name] ?? ''

const clientExitLabel = (name: string): string => {
  if (!clientExitsLoaded.value) return '-'
  const value = clientExitValue(name)
  const parsed = parseClientExit(value)
  switch (parsed.kind) {
    case 'default':
      return i18n.global.t('freeNode.clientExitDefault')
    case 'direct':
      return i18n.global.t('freeNode.exitDirect')
    case 'warp':
      return i18n.global.t('freeNode.exitWarp')
    case 'vpngate-group':
      return i18n.global.t('freeNode.exitVpnGate')
    case 'vpngate-node': {
      const country = exitNodeCountries.value[value]
      return country ? `${country} ${parsed.ip}` : `${parsed.hostname} ${parsed.ip}`
    }
    default:
      return value
  }
}

// Health of a client's VPN Gate exit, or null for exits that have no
// tunnel to wait for (default/direct/WARP) and before the mapping loads.
// A pinned node with nothing reported shows unknown, not usable.
const clientExitHealth = (name: string): NodeHealth | null => {
  if (!clientExitsLoaded.value) return null
  const value = clientExitValue(name)
  const kind = parseClientExit(value).kind
  if (kind !== 'vpngate-node' && kind !== 'vpngate-group') return null
  return mergeClientExitHealth(
    clientExitHealthRaw.value[name] ?? clientExitStatuses.value[name]?.current?.health,
    clientExitOffline.value[name],
    clientExitErrors.value[name],
    kind === 'vpngate-node' ? exitNodeHealth.value[value] : undefined,
  )
}

const clientExitHealthDetail = (name: string) => {
  // The verbatim no-available reason line already says it; the short
  // category detail would only repeat it underneath.
  if (clientNoAvailableReason(name)) return null
  const detail = healthDetailDisplay(clientExitHealth(name))
  return detail && (detail.tone === 'muted' || detail.text) ? detail : null
}

// Tick driving the connecting elapsed / failover countdown text, so
// "连接中" always shows how long it has waited and when the automatic
// same-country switch is due instead of spinning with no information.
// Runs at 1s only while some exit is connecting (see the watch below).
const nowSeconds = ref(Math.floor(Date.now() / 1000))
const clientConnecting = (name: string) =>
  connectingDisplay(clientExitHealth(name), nowSeconds.value, locale)

// No usable exit left for this client: the backend says so on the
// current node, or the pin names something that does not exist.
// Traffic is stopped (fail-closed), so this is a red alert, not a
// quiet status.
const clientNoAvailable = (name: string): boolean => {
  if (!clientExitsLoaded.value) return false
  const kind = parseClientExit(clientExitValue(name)).kind
  if (kind !== 'vpngate-node' && kind !== 'vpngate-group') return false
  return clientExitStatuses.value[name]?.current?.noAvailable === true
    || clientExitExists.value[name] === false
}

// Why there is no usable same-country node, in the backend's own
// words (current.alert / per-client error / health.error), shown
// verbatim under the red label. '' when the backend gave no reason.
const clientNoAvailableReason = (name: string): string => {
  if (!clientNoAvailable(name)) return ''
  return (clientExitStatuses.value[name]?.current?.alert
    || clientExitErrors.value[name]
    || clientExitHealth(name)?.error
    || '').trim()
}

// The node actually serving the client, shown when it is not already
// the label (after an automatic failover it differs from the pin).
const clientCurrentLabel = (name: string): string => {
  const current = clientExitStatuses.value[name]?.current
  if (!current?.label) return ''
  const label = clientExitLabel(name)
  if (current.ip && label.includes(current.ip)) return ''
  return current.label === label ? '' : current.label
}

const formatSwitchTime = (value: string | number): string => {
  const date = typeof value === 'number'
    ? new Date(value < 1e12 ? value * 1000 : value)
    : new Date(value)
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleString(locale)
}

// "已自动切换 原X → 现Y · 时间 · 原因", '' when never switched.
const clientLastSwitchText = (name: string): string => {
  const last = clientExitStatuses.value[name]?.lastSwitch
  if (!last) return ''
  const from = last.fromLabel || '?'
  const to = last.toLabel
    || clientExitStatuses.value[name]?.current?.label
    || clientExitLabel(name)
  let text = i18n.global.t('freeNode.autoSwitched', { from, to })
  if (last.at != null) text += ` · ${formatSwitchTime(last.at)}`
  if (last.reason) {
    const key = switchReasonLabelKey(last.reason)
    text += ` · ${key ? i18n.global.t(key) : last.reason}`
  }
  return text
}

// While any client's exit is still connecting, re-read the mapping and
// pool health every few seconds (visible page only, one timer at a time)
// so the column settles into ready/failed without a manual reload. The
// same re-read carries current/last_switch, so an automatic failover
// (including the new node connecting again, and its switch record)
// appears on its own; the slow poll below keeps that true after the
// exit is ready again.
const anyExitConnecting = computed((): boolean =>
  Object.keys(clientExits.value).some(name => clientExitHealth(name)?.state === 'connecting'))
let exitPollTimer: ReturnType<typeof setTimeout> | null = null
let exitPollInFlight = false
const stopExitPolling = () => {
  if (exitPollTimer != null) {
    clearTimeout(exitPollTimer)
    exitPollTimer = null
  }
}
const anyVpnGateExit = computed((): boolean =>
  Object.values(clientExits.value).some(value => {
    const kind = parseClientExit(value).kind
    return kind === 'vpngate-node' || kind === 'vpngate-group'
  }))
const scheduleExitPolling = () => {
  stopExitPolling()
  if (document.visibilityState !== 'visible') return
  // Fast while a tunnel is connecting; slow otherwise, but still
  // polling while a VPN Gate exit is in use so an automatic
  // failover (current node / last switch) appears on its own.
  const delay = anyExitConnecting.value ? 5000 : (anyVpnGateExit.value ? 30000 : 0)
  if (!delay) return
  exitPollTimer = setTimeout(async () => {
    exitPollTimer = null
    if (exitPollInFlight) {
      scheduleExitPolling()
      return
    }
    exitPollInFlight = true
    await loadClientExits()
    exitPollInFlight = false
    scheduleExitPolling()
  }, delay)
}
const onExitVisibilityChange = () => scheduleExitPolling()
watch([anyExitConnecting, anyVpnGateExit], scheduleExitPolling)
// 1s tick for the elapsed/countdown text while connecting; the 5s
// poll above refreshes the underlying health (and any failover).
let connectingTickTimer: ReturnType<typeof setInterval> | null = null
watch(anyExitConnecting, (connecting) => {
  if (connecting && connectingTickTimer == null) {
    nowSeconds.value = Math.floor(Date.now() / 1000)
    connectingTickTimer = setInterval(() => {
      nowSeconds.value = Math.floor(Date.now() / 1000)
    }, 1000)
  } else if (!connecting && connectingTickTimer != null) {
    clearInterval(connectingTickTimer)
    connectingTickTimer = null
  }
}, { immediate: true })
onMounted(() => document.addEventListener('visibilitychange', onExitVisibilityChange))
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onExitVisibilityChange)
  stopExitPolling()
  if (connectingTickTimer != null) clearInterval(connectingTickTimer)
})

const itemPerPage = ref(localStorage.getItem('items-per-page') || '10')

const setItemPerPage = (items: number) => {
  itemPerPage.value = items.toString()
  localStorage.setItem('items-per-page', items.toString())
}

const modal = ref({
  visible: false,
  id: 0,
})

const delOverlay = ref(new Array<boolean>(clients.value.length).fill(false))

const showModal = async (id: number) => {
  modal.value.id = id
  modal.value.visible = true
}
const closeModal = () => {
  modal.value.visible = false
  // The dialog may have saved a new exit (or a rename); re-read the mapping.
  loadClientExits()
}

const toggling = ref<Record<number, boolean>>({})

const toggleEnable = async (item: ClientRow, val: boolean) => {
  if (item.enable === val) return
  toggling.value = { ...toggling.value, [item.id]: true }
  const full = await Data().loadClients(item.id)
  if (full?.id) {
    full.enable = val
    await Data().save("clients", "edit", full)
  }
  toggling.value = { ...toggling.value, [item.id]: false }
}

const delClient = async (id: number) => {
  const index = clients.value.findIndex(c => c.id === id)
  const success = await Data().save("clients", "del", id)
  if (success) {
    delOverlay.value[index] = false
    loadClientExits()
  }
}

const qrcode = ref({
  visible: false,
  id: 0,
})

const showQrCode = (id: number) => {
  qrcode.value.id = id
  qrcode.value.visible = true
}
const closeQrCode = () => {
  qrcode.value.visible = false
}

const stats = ref({
  visible: false,
  resource: "user",
  tag: "",
})

const showStats = (tag: string) => {
  stats.value.tag = tag
  stats.value.visible = true
}
const closeStats = () => {
  stats.value.visible = false
}

const sessions = ref({
  visible: false,
  tag: "",
})

const showSessions = (tag: string) => {
  sessions.value.tag = tag
  sessions.value.visible = true
}
const closeSessions = () => {
  sessions.value.visible = false
}

const doFilter = () => {
  let filteredClients = clients.value.slice()
  if (filterSettings.value.group != '-') {
    filteredClients = filteredClients.filter(c => c.group == filterSettings.value.group)
  }
  if (filterSettings.value.text.length>0) {
    // includes, not search: String.search compiles its argument as a regular
    // expression, so typing "a.b" matched anything with a character between a
    // and b, and an unbalanced "(" threw out of the filter entirely.
    const txt = filterSettings.value.text.toLowerCase()
    filteredClients = filteredClients.filter(c =>
      (c.name ?? '').toLowerCase().includes(txt) || (c.desc ?? '').toLowerCase().includes(txt))
  }
  switch (filterSettings.value.state) {
    case "disable":
      filteredClients = filteredClients.filter(c => c.enable == false)
      break
    case "expired":
      filteredClients = filteredClients.filter(c => c.expiry > 0 && c.expiry < (Date.now()/1000) )
      break
    case "online":
      filteredClients = filteredClients.filter(c => Data().onlines?.user?.includes(c.name))
      break
  }
  filterSettings.value.filteredClients = filteredClients
  filterSettings.value.enabled = true
  filterMenu.value = false
}

const clearFilter = () => {
  filterSettings.value = {
    enabled: false,
    state: '',
    group: '-',
    text: '',
    filteredClients: <ClientRow[]>[]
  }
  filterMenu.value = false
}

const addBulkModal = ref(false)

const addBulk = () => {
  addBulkModal.value = true
  actionMenu.value = false
}

const closeAddBulk = () => {
  addBulkModal.value = false
  loadClientExits()
}

const editBulkModal = ref(false)

const editBulk = () => {
  editBulkModal.value = true
  actionMenu.value = false
}

const closeEditBulk = () => {
  editBulkModal.value = false
  loadClientExits()
}

const resetTrafficModal = ref(false)
const resetTrafficLoading = ref(false)

const confirmResetTraffic = () => {
  resetTrafficModal.value = true
  actionMenu.value = false
}

const resetTraffic = async () => {
  resetTrafficLoading.value = true
  const msg = await HttpUtils.post('api/resetTraffic', {})
  resetTrafficLoading.value = false
  if (msg.success) {
    resetTrafficModal.value = false
    await Data().loadData()
  }
}

const percent = (c: Client) => { return c.volume>0 ? Math.round((c.up+c.down) *100 / c.volume) : 0 }
const percentColor = (c: Client) => { return (c.up+c.down) >= c.volume ? 'error' : percent(c)>90 ? 'warning' : 'success' }

</script>
<style>
.v-data-table__tr--mobile td {
  height: fit-content;
  min-height: 36px !important;
}
.v-data-table__tr--mobile td div {
  width:max-content;
}
</style>