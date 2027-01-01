<template>
  <v-dialog
    transition="dialog-bottom-transition"
    width="800"
  >
    <v-card
      class="rounded-lg"
      :loading="loading"
    >
      <v-card-title>
        {{ $t('actions.' + title) + " " + $t('objects.client') }}
      </v-card-title>
      <v-divider />
      <v-skeleton-loader
        v-if="loading"
        class="mx-auto border"
        width="95%"
        type="card, text, divider, list-item-two-line"
      />
      <v-card-text style="padding: 0 16px; overflow-y: scroll;">
        <v-container
          style="padding: 0;"
          :hidden="loading"
        >
          <v-tabs
            v-model="tab"
            align-tabs="center"
          >
            <v-tab value="t1">
              {{ $t('client.basics') }}
            </v-tab>
            <v-tab value="t2">
              {{ $t('client.config') }}
            </v-tab>
            <v-tab value="t3">
              {{ $t('client.links') }}
            </v-tab>
          </v-tabs>
          <v-window v-model="tab">
            <v-window-item value="t1">
              <v-row>
                <v-col
                  cols="12"
                  sm="6"
                  md="4"
                >
                  <v-switch
                    v-model="client.enable"
                    color="primary"
                    :label="$t('enable')"
                    hide-details
                  />
                </v-col>
                <v-col
                  cols="12"
                  sm="6"
                  md="4"
                >
                  <v-combobox
                    v-model="client.group"
                    :items="groups"
                    :label="$t('client.group')"
                    hide-details
                  />
                </v-col>
              </v-row>
              <v-row>
                <v-col
                  cols="12"
                  sm="6"
                  md="4"
                >
                  <v-text-field
                    v-model="client.name"
                    :label="$t('client.name')"
                    hide-details
                  />
                </v-col>
                <v-col
                  cols="12"
                  sm="6"
                  md="4"
                >
                  <v-text-field
                    v-model="client.desc"
                    :label="$t('client.desc')"
                    hide-details
                  />
                </v-col>
                <v-col
                  cols="12"
                  sm="6"
                  md="4"
                >
                  <v-text-field
                    v-model="client.remark"
                    :label="$t('client.remark')"
                    hide-details
                  />
                </v-col>
              </v-row>
              <v-row>
                <v-col
                  cols="12"
                  sm="6"
                  md="4"
                >
                  <v-text-field
                    v-model.number="Volume"
                    type="number"
                    min="0"
                    :label="$t('stats.volume')"
                    suffix="GiB"
                    hide-details
                  />
                </v-col>
                <v-col
                  v-if="!(client.delayStart && !client.autoReset)"
                  cols="12"
                  sm="6"
                  md="4"
                >
                  <DatePick
                    :expiry="expDate"
                    @submit="setDate"
                  />
                </v-col>
                <v-col
                  v-if="client.autoReset || client.delayStart"
                  cols="12"
                  sm="6"
                  md="4"
                >
                  <v-text-field
                    v-model.number="resetDays"
                    type="number"
                    min="1"
                    :label="$t('client.resetDays')"
                    hide-details
                  />
                </v-col>
              </v-row>
              <v-row>
                <v-col
                  cols="12"
                  sm="6"
                  md="4"
                >
                  <v-switch
                    v-model="delayStart"
                    color="primary"
                    :disabled="client.up+client.down>0"
                    :label="$t('client.delayStart')"
                    hide-details
                  />
                </v-col>
                <v-col
                  cols="12"
                  sm="6"
                  md="4"
                >
                  <v-switch
                    v-model="autoReset"
                    color="primary"
                    :label="$t('client.autoReset')"
                    hide-details
                  />
                </v-col>
              </v-row>
              <v-row v-if="id > 0">
                <v-col
                  cols="12"
                  sm="6"
                  md="4"
                  class="d-flex flex-column"
                >
                  <div class="d-flex justify-space-between align-center">
                    <div>
                      {{ $t('stats.usage') }}: {{ total }}<sup
                        v-if="percent>0"
                        dir="ltr"
                      >({{ percent }}%)</sup>
                    </div>
                    <v-btn
                      :aria-label="$t('reset')"
                      density="compact"
                      variant="text"
                      icon="mdi-restore"
                      @click="resetUsage"
                    >
                      <v-tooltip
                        activator="parent"
                        location="top"
                      >
                        {{ $t('reset') }}
                      </v-tooltip>
                      <v-icon />
                    </v-btn>
                  </div>
                  <v-progress-linear
                    v-if="client.volume>0"
                    v-model="percent"
                    :color="percentColor"
                    bottom
                  />
                </v-col>
                <v-col
                  cols="12"
                  sm="6"
                  md="4"
                >
                  <v-icon
                    icon="mdi-upload"
                    color="warning"
                  /><span class="text-warning">{{ up }}</span>
                  / 
                  <v-icon
                    icon="mdi-download"
                    color="success"
                  /><span class="text-success">{{ down }}</span>
                </v-col>
              </v-row>
              <v-row v-if="id >0 && client.autoReset">
                <v-col
                  cols="12"
                  sm="6"
                  md="4"
                >
                  <div class="text-medium-emphasis">
                    {{ $t('client.nextReset') }}
                  </div>
                  <div dir="ltr">
                    {{ nextResetFormatted }}
                  </div>
                </v-col>
                <v-col
                  cols="12"
                  sm="6"
                  md="4"
                >
                  <div class="text-medium-emphasis">
                    {{ $t('main.stats.totalUsage') }}
                  </div>
                  <div>
                    <v-icon
                      icon="mdi-upload"
                      color="warning"
                    /><span class="text-warning">{{ totalUp }}</span>
                    /
                    <v-icon
                      icon="mdi-download"
                      color="success"
                    /><span class="text-success">{{ totalDown }}</span>
                  </div>
                </v-col>
              </v-row>
              <v-row>
                <v-col cols="12">
                  <v-select
                    v-model="exitValue"
                    :items="exitItems"
                    :label="$t('freeNode.exitLabel')"
                    hide-details
                    :loading="exitLoadPending"
                    @update:model-value="exitDirty = true"
                  />
                  <div class="text-caption text-medium-emphasis mt-1">
                    {{ $t('freeNode.clientExitHint') }}
                  </div>
                  <v-alert
                    v-if="exitOffline"
                    type="error"
                    variant="tonal"
                    density="compact"
                    class="mt-2"
                    :text="exitOfflineText"
                  />
                  <v-alert
                    v-else-if="exitHealthNotice"
                    :type="exitHealthNotice.type"
                    variant="tonal"
                    density="compact"
                    class="mt-2"
                  >
                    <div class="d-flex align-center ga-3">
                      <v-progress-circular
                        v-if="exitHealthNotice.spinning"
                        indeterminate
                        size="16"
                        width="2"
                      />
                      <span>{{ exitHealthNotice.text }}</span>
                    </div>
                  </v-alert>
                </v-col>
              </v-row>
              <v-row>
                <v-col>
                  <v-select
                    v-model="clientInbounds"
                    :items="inboundTags"
                    :label="$t('client.inboundTags')"
                    clearable
                    multiple
                    chips
                    hide-details
                  >
                    <template #append>
                      <v-icon
                        v-tooltip:top="$t('all')"
                        :aria-label="$t('all')"
                        icon="mdi-set-all"
                        @click="setAllInbounds"
                      />
                    </template>
                  </v-select>
                </v-col>
              </v-row>
            </v-window-item>
            <v-window-item value="t2">
              <v-row>
                <v-col
                  cols="12"
                  sm="6"
                  md="4"
                >
                  <v-btn
                    variant="tonal"
                    @click="shuffle()"
                  >
                    {{ $t('reset') + ' - ' + $t('all') }}<v-icon icon="mdi-refresh" />
                  </v-btn>
                </v-col>
              </v-row>
              <v-row
                v-for="key in Object.keys(clientConfig)"
                :key="key"
              >
                <v-col
                  cols="12"
                  md="3"
                  align="end"
                  align-self="center"
                >
                  {{ key }}
                  <v-icon
                    v-tooltip:top="$t('reset')"
                    :aria-label="$t('reset')"
                    icon="mdi-refresh"
                    @click="shuffle(key)"
                  />
                </v-col>
                <v-col>
                  <v-text-field
                    v-if="clientConfig[key].password != undefined"
                    v-model="clientConfig[key].password"
                    label="Password"
                    hide-details
                  />
                  <v-text-field
                    v-if="clientConfig[key].uuid != undefined"
                    v-model="clientConfig[key].uuid"
                    label="UUID"
                    hide-details
                  />
                  <v-text-field
                    v-if="key == 'vless'"
                    v-model="clientConfig[key].flow"
                    label="Flow"
                    hide-details
                  />
                  <v-text-field
                    v-if="key == 'hysteria'"
                    v-model="clientConfig[key].auth_str"
                    label="Auth"
                    hide-details
                  />
                  <v-text-field
                    v-if="key == 'snell'"
                    v-model="clientConfig[key].userkey"
                    label="User Key"
                    hide-details
                  />
                </v-col>
              </v-row>
            </v-window-item>
            <v-window-item value="t3">
              <v-row
                v-for="(lnk, index) in links"
                :key="index"
              >
                <v-col cols="auto">
                  {{ index + 1 }}
                </v-col>
                <v-col style="direction: ltr; overflow-y: hidden;">
                  {{ lnk.uri }}
                </v-col>
              </v-row>
              <v-row>
                <v-col>
                  <v-btn
                    color="primary"
                    @click="extLinks.push({ type: 'external', uri: ''})"
                  >
                    {{ $t('actions.add') }} {{ $t('client.external') }}
                  </v-btn>
                </v-col>
              </v-row>
              <v-row
                v-for="(lnk, index) in extLinks"
                :key="index"
              >
                <v-col>
                  <v-text-field
                    v-model="lnk.uri"
                    dir="ltr"
                    :label="$t('client.external') + ' ' + (index+1)"
                    append-icon="mdi-delete"
                    placeholder="<protocol>://<data>"
                    @click:append="extLinks.splice(index,1)"
                  />
                </v-col>
              </v-row>
              <v-row>
                <v-col>
                  <v-btn
                    color="primary"
                    @click="subLinks.push({ type: 'sub', uri: ''})"
                  >
                    {{ $t('actions.add') }} {{ $t('client.sub') }}
                  </v-btn>
                </v-col>
              </v-row>
              <v-row
                v-for="(lnk, index) in subLinks"
                :key="index"
              >
                <v-col>
                  <v-text-field
                    v-model="lnk.uri"
                    dir="ltr"
                    :label="$t('client.sub') + ' ' + (index+1)"
                    append-icon="mdi-delete"
                    placeholder="http[s]://<domain>[:]<port>/<path>"
                    @click:append="subLinks.splice(index,1)"
                  />
                </v-col>
              </v-row>
            </v-window-item>
          </v-window>
        </v-container>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn
          color="primary"
          variant="outlined"
          @click="closeModal"
        >
          {{ $t('actions.close') }}
        </v-btn>
        <v-btn
          color="primary"
          variant="tonal"
          :loading="loading"
          @click="saveChanges"
        >
          {{ $t('actions.save') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script lang="ts">
import { createClient, randomConfigs, updateConfigs, Link, shuffleConfigs } from '@/types/clients'
import DatePick from '@/components/DateTime.vue'
import { HumanReadable } from '@/plugins/utils'
import Data from '@/store/modules/data'
import HttpUtils from '@/plugins/httputil'
import { buildExitNodeItems, clientExitNodeValue, parseClientExit, type ExitNodeItem, type ExitPoolNode } from '@/plugins/exitSelection'
import {
  connectingDisplay,
  healthDetailDisplay,
  healthDisplay,
  mergeClientExitHealth,
  setExitNotice,
  shortErrorDisplay,
  type NodeHealth,
  type NodeHealthRaw,
} from '@/plugins/exitHealth'
import { locale } from '@/locales'
import { push } from 'notivue'
import type { PropType } from 'vue'

// api/getClientExits answers with the per-client exit mapping keyed by
// client name; '' (or no entry) means the client follows its inbound's
// exit. offline marks clients whose pinned node has left the pool.
// api/setClientExit takes { client, exit } with the same value format.
interface ClientExitsReply {
  exits: Record<string, string>
  offline: Record<string, boolean>
  // Per-client exit health / offline reason, when the backend reports
  // them; absent on older backends (pool node health is the fallback).
  health?: Record<string, NodeHealthRaw>
  error?: Record<string, string> | string
  errors?: Record<string, string>
}
// The slice of api/getVpnGatePool the exit dropdown needs: the selected
// countries the node options are filtered by, and the pool nodes
// themselves (older backends only send the materialised selected few).
interface VpnGatePoolReply {
  config?: { countries?: string[] }
  nodes?: ExitPoolNode[]
  selected?: ExitPoolNode[]
}

// The per-protocol credentials of a client. The type is internal to
// @/types/clients, so it is taken from what builds one.
type ClientConfig = ReturnType<typeof randomConfigs>

// An inbound the client can be attached to, as the parent lists them.
interface InboundTag {
  title: string
  value: number
}

export default {
  components: { DatePick },
  props: {
    visible: { type: Boolean, required: true },
    id: { type: Number, required: true },
    inboundTags: { type: Array as PropType<InboundTag[]>, required: true },
    groups: { type: Array as PropType<string[]>, required: true },
  },
  emits: ['close'],
  data() {
    return {
      client: createClient(),
      title: "add",
      loading: false,
      tab: "t1",
      clientConfig: <ClientConfig>{},
      links: <Link[]>[],
      extLinks: <Link[]>[],
      subLinks: <Link[]>[],
      // The per-client exit chosen in the form, kept outside the client
      // object: it is stored by api/setClientExit, not in the client
      // config. '' follows the inbound's exit.
      exitValue: '',
      // Set when the operator actually touched the dropdown. If loading
      // the current mapping failed and they did not, saving must not send
      // the '' placeholder and silently clear a mapping we never saw.
      exitDirty: false,
      exitLoadFailed: false,
      // True while the mapping/node options are still loading. Saving in
      // that window without touching the dropdown must not send the ''
      // placeholder either: the stored mapping has not been seen yet.
      exitLoadPending: false,
      // The stored exit value the backend reported offline, '' when none.
      // Kept as a value, not a flag: picking a different exit in the
      // dropdown must not keep the offline alert (now naming the new
      // choice), and picking the offline node again must bring it back.
      exitOfflineValue: '',
      // Specific VPN Gate pool nodes offered as exits, loaded from
      // api/getVpnGatePool when the dialog opens. Empty until (or unless)
      // that load lands; the built-in options never depend on it.
      exitNodeItems: [] as ExitNodeItem[],
      // Health by exit value ('vpngate:<hostname>|<ip>') from the pool,
      // and this client's own reported health, for the status alert and
      // the after-save notice. Empty until the loads land.
      exitNodeHealth: {} as Record<string, NodeHealthRaw | undefined>,
      exitHealthRaw: undefined as NodeHealthRaw | undefined,
      exitHealthError: '',
      // Client name the stored exit mapping was loaded under (a rename
      // typed in the form does not move the mapping until save), for
      // the connecting-health poll below.
      exitClientName: '',
      // Tick driving the connecting elapsed / failover countdown text
      // while the dialog is open, plus the 5s health poll that lets a
      // connecting exit settle (or auto-switch) without reopening.
      exitNowSeconds: Math.floor(Date.now() / 1000),
      exitTickTimer: null as ReturnType<typeof setInterval> | null,
      exitHealthPollTimer: null as ReturnType<typeof setTimeout> | null,
      exitHealthPollInFlight: false,
      // Id of a just-created client, once the save lands. If setting the
      // exit then fails and the dialog stays open, a retry must edit that
      // client instead of creating a second one.
      savedId: 0,
      // Goes up on every open/reset so a slow exit load from a previous
      // opening cannot backfill this one.
      exitLoadSeq: 0,
    }
  },
  computed: {
    clientInbounds: {
      get() { return this.client.inbounds.length>0 ? [...this.client.inbounds].sort() : [] },
      set(v:number[]) { this.client.inbounds = v.length == 0 ?  [] : v.sort() }
    },
    expDate: {
      get() { return this.client.expiry},
      set(v:number) { this.client.expiry = v }
    },
    Volume: {
      get() { return this.client.volume == 0 ? 0 : (this.client.volume / (1024 ** 3)) },
      set(v:number) { this.client.volume = v > 0 ? v*(1024 ** 3) : 0 }
    },
    delayStart: {
      get() { return this.client.delayStart?? false },
      set(v:boolean) {
        this.client.delayStart = v
        this.client.resetDays = v ? 1 : 0
        if (v && !this.autoReset) this.client.expiry = 0
      }
    },
    autoReset: {
      get() { return this.client.autoReset?? false },
      set(v:boolean) {
        this.client.autoReset = v
        this.client.resetDays = v ? 1 : 0
        if (!v) this.client.nextReset = 0
      }
    },
    resetDays: {
      get() { return this.client.resetDays?? 1 },
      set(v:number|null) {
        if (!v) v = 1
        if (this.client.nextReset && this.client.nextReset > 0) {
          this.client.nextReset += (v-(this.client.resetDays?? 0))*24*60*60
        }
        this.client.resetDays = v
      }
    },
    up() :string { return HumanReadable.sizeFormat(this.client.up) },
    down() :string { return HumanReadable.sizeFormat(this.client.down) },
    total() :string { return HumanReadable.sizeFormat(this.client.down + this.client.up) },
    totalUp() :string { return HumanReadable.sizeFormat((this.client.totalUp ?? 0) + this.client.up) },
    totalDown() :string { return HumanReadable.sizeFormat((this.client.totalDown ?? 0) + this.client.down) },
    nextResetFormatted() :string {
      const ts = this.client.nextReset?? 0
      if (ts == 0) return '-'
      const date = new Date(ts*1000)
      return date.toLocaleString(locale)
    },
    exitItems(): ExitNodeItem[] {
      const items = [
        { title: this.$t('freeNode.clientExitDefault'), value: '' },
        { title: this.$t('freeNode.exitDirect'), value: 'direct' },
        { title: this.$t('freeNode.exitWarp'), value: 'warp-free' },
        { title: this.$t('freeNode.exitVpnGate'), value: 'exit-vpngate' },
        ...this.exitNodeItems,
      ]
      // A stored exit outside the known options (e.g. a pool node that has
      // since rotated out and the pool load failed) stays visible and
      // selectable as itself, so saving never silently clears it.
      if (this.exitValue && !items.some(i => i.value === this.exitValue)) {
        const parsed = parseClientExit(this.exitValue)
        const title = parsed.kind === 'vpngate-node'
          ? `${parsed.hostname} ${parsed.ip}`
          : this.exitValue
        items.push({ title, value: this.exitValue })
      }
      return items
    },
    exitOffline(): boolean {
      return this.exitOfflineValue !== '' && this.exitOfflineValue === this.exitValue
    },
    // Health of the exit currently chosen in the dropdown, when it is a
    // VPN Gate exit. The per-client report only describes the stored
    // mapping, so it applies only while the dropdown still shows it;
    // a freshly picked node is judged by its pool health.
    exitHealth(): NodeHealth | null {
      const kind = parseClientExit(this.exitValue).kind
      if (kind !== 'vpngate-node' && kind !== 'vpngate-group') return null
      const stored = this.exitOfflineValue === this.exitValue || !this.exitDirty
      return mergeClientExitHealth(
        stored ? this.exitHealthRaw : undefined,
        this.exitOffline,
        this.exitHealthError,
        kind === 'vpngate-node' ? this.exitNodeHealth[this.exitValue] : undefined,
      )
    },
    exitHealthNotice(): { type: 'info' | 'success' | 'error' | 'warning', text: string, spinning: boolean } | null {
      const health = this.exitHealth
      if (!health) return null
      const display = healthDisplay(health)
      const label = this.$t(display.labelKey)
      // A ready node with a pending-confirmation hint stays a success
      // notice with the hint as a muted suffix; connecting/untested
      // nodes never show the attached error as a failure; a failed node
      // appends only the short unmapped reason, if any.
      const hint = healthDetailDisplay(health)
      let detail = label
      if (health.state === 'ready') {
        if (health.exitIp) detail = `${label} · ${health.exitIp}`
        if (hint?.pendingConfirm) detail = `${detail} (${this.$t(hint.labelKey)})`
      } else if (health.state === 'connecting') {
        // Never a bare spinner: how long it has waited, and when the
        // automatic same-country switch is due (or the generic
        // about-2-minutes hint when no deadline was reported).
        const connecting = connectingDisplay(health, this.exitNowSeconds, locale)
        if (connecting?.elapsedText) {
          detail = `${label} · ${this.$t('freeNode.healthConnectingElapsed', { duration: connecting.elapsedText })}`
        }
        if (connecting) {
          detail = `${detail} (${this.$t(connecting.hintLabelKey, { duration: connecting.remainingText })})`
        }
      } else if (health.state === 'failed' && hint?.text) {
        detail = `${label}: ${hint.text}`
      }
      return {
        type: health.state === 'ready' ? 'success' : health.state === 'failed' ? 'error' : 'warning',
        text: detail,
        spinning: display.spinning,
      }
    },
    exitOfflineText(): string {
      const parsed = parseClientExit(this.exitValue)
      const node = parsed.kind === 'vpngate-node' ? `${parsed.hostname} ${parsed.ip}` : this.exitValue
      const text = this.$t('freeNode.clientExitOffline', { node })
      // The backend's own reason (e.g. no usable same-country node),
      // verbatim when it gave one.
      const reason = (this.exitHealthError || this.exitHealth?.error || '').trim()
      return reason ? `${text} ${reason}` : text
    },
    percent() :number { return this.client.volume>0 ? Math.round((this.client.up + this.client.down) *100 / this.client.volume) : 0 },
    percentColor() :string { return (this.client.up+this.client.down) >= this.client.volume ? 'error' : this.percent>90 ? 'warning' : 'success' },
  },
  watch: {
    visible(newValue) {
      if (newValue) {
        this.startExitTick()
        this.updateData(this.$props.id)
      } else {
        this.stopExitTimers()
      }
    },
    // Picking a different (connecting) node starts the health poll
    // for it; picking a ready/non-VPN-Gate exit stops it.
    exitValue() {
      this.scheduleExitHealthPolling()
    },
  },
  beforeUnmount() {
    this.stopExitTimers()
  },
  methods: {
    async updateData(id: number, loadExit = true) {
      const seq = ++this.exitLoadSeq
      this.exitValue = ''
      this.exitDirty = false
      this.exitLoadFailed = false
      this.exitLoadPending = loadExit
      this.exitOfflineValue = ''
      this.exitNodeItems = []
      this.exitNodeHealth = {}
      this.exitHealthRaw = undefined
      this.exitHealthError = ''
      this.exitClientName = ''
      this.savedId = 0
      if (id > 0) {
        this.loading = true
        const newData = await Data().loadClients(id)
        this.client = createClient(newData)
        this.title = "edit"
        this.clientConfig = <ClientConfig>this.client.config
        this.loading = false
      }
      else {
        this.client = createClient()
        this.title = "add"
        this.clientConfig = randomConfigs('client')
      }
      this.links = this.client.links?.filter(l => l.type == 'local')?? []
      this.extLinks = this.client.links?.filter(l => l.type == 'external')?? []
      this.subLinks = this.client.links?.filter(l => l.type == 'sub')?? []
      this.tab = "t1"
      this.loading = false
      if (loadExit) {
        // The mapping first: which node is pinned decides what the node
        // options must include even when the country filter drops it.
        if (id > 0) await this.loadClientExit(this.client.name, seq)
        if (seq === this.exitLoadSeq) await this.loadExitNodes(seq)
        if (seq === this.exitLoadSeq) this.exitLoadPending = false
        // A connecting exit keeps refreshing while the dialog is open.
        if (seq === this.exitLoadSeq) this.scheduleExitHealthPolling()
      }
    },
    // Backfill the exit dropdown from the stored mapping; no mapping (or
    // an empty exit) means the client follows its inbound's exit.
    async loadClientExit(name: string, seq: number) {
      this.exitClientName = name
      const msg = await HttpUtils.get<ClientExitsReply>('api/getClientExits')
      if (seq !== this.exitLoadSeq) return
      if (!msg.success || !msg.obj) {
        // HttpUtils has already shown the backend error.
        this.exitLoadFailed = true
        return
      }
      // A choice already made while this was loading wins over the
      // backfill; the offline flag still describes the stored mapping.
      if (!this.exitDirty) this.exitValue = msg.obj.exits?.[name] ?? ''
      this.exitOfflineValue = msg.obj.offline?.[name] === true ? (msg.obj.exits?.[name] ?? '') : ''
      this.exitHealthRaw = msg.obj.health?.[name]
      this.exitHealthError = (typeof msg.obj.error === 'object' ? msg.obj.error?.[name] : undefined)
        ?? msg.obj.errors?.[name] ?? ''
    },
    // Offer each pool node in the selected countries as a specific exit,
    // by 'vpngate:<hostname>|<ip>', labelled with its country and IP. The
    // pinned node is always included. Best-effort: a failed load leaves
    // the built-in options untouched and never blocks the dialog.
    async loadExitNodes(seq: number) {
      const msg = await HttpUtils.get<VpnGatePoolReply>('api/getVpnGatePool')
      if (seq !== this.exitLoadSeq) return
      if (!msg.success || !msg.obj) {
        this.exitNodeItems = []
        return
      }
      const nodes = msg.obj.nodes?.length ? msg.obj.nodes : (msg.obj.selected ?? [])
      this.exitNodeHealth = Object.fromEntries(
        nodes.filter(n => n.hostname && n.ip).map(n => [clientExitNodeValue(n), n.health]),
      )
      this.exitNodeItems = buildExitNodeItems(nodes, msg.obj.config?.countries ?? [], this.exitValue, {
        current: this.$t('freeNode.currentExit'),
        notInPool: this.$t('freeNode.exitNodeNotInPool'),
        health: (node) => this.$t(healthDisplay(node.health).labelKey),
      })
    },
    startExitTick() {
      this.exitNowSeconds = Math.floor(Date.now() / 1000)
      if (this.exitTickTimer == null) {
        this.exitTickTimer = setInterval(() => {
          this.exitNowSeconds = Math.floor(Date.now() / 1000)
        }, 1000)
      }
    },
    stopExitTimers() {
      if (this.exitTickTimer != null) {
        clearInterval(this.exitTickTimer)
        this.exitTickTimer = null
      }
      if (this.exitHealthPollTimer != null) {
        clearTimeout(this.exitHealthPollTimer)
        this.exitHealthPollTimer = null
      }
    },
    // While the chosen exit is connecting, re-read its health every
    // 5s (dialog open only, one timer at a time) so it settles into
    // ready/failed — or the automatic same-country switch lands —
    // without reopening the dialog. The dropdown choice itself is
    // never touched by a poll.
    scheduleExitHealthPolling() {
      if (this.exitHealthPollTimer != null) {
        clearTimeout(this.exitHealthPollTimer)
        this.exitHealthPollTimer = null
      }
      if (!this.$props.visible || this.exitHealth?.state !== 'connecting') return
      const seq = this.exitLoadSeq
      this.exitHealthPollTimer = setTimeout(async () => {
        this.exitHealthPollTimer = null
        if (this.exitHealthPollInFlight) {
          this.scheduleExitHealthPolling()
          return
        }
        this.exitHealthPollInFlight = true
        await this.refreshExitHealth(seq)
        this.exitHealthPollInFlight = false
        if (seq === this.exitLoadSeq) this.scheduleExitHealthPolling()
      }, 5000)
    },
    async refreshExitHealth(seq: number) {
      const name = this.exitClientName
      const [exitMsg, poolMsg] = await Promise.all([
        name
          ? HttpUtils.get<ClientExitsReply>('api/getClientExits')
          : Promise.resolve(null),
        HttpUtils.get<VpnGatePoolReply>('api/getVpnGatePool'),
      ])
      if (seq !== this.exitLoadSeq || !this.$props.visible) return
      // A failed poll keeps the last known state (and does not mark
      // the exit load failed: saving must stay possible).
      if (exitMsg?.success && exitMsg.obj && name) {
        this.exitHealthRaw = exitMsg.obj.health?.[name]
        this.exitHealthError = (typeof exitMsg.obj.error === 'object' ? exitMsg.obj.error?.[name] : undefined)
          ?? exitMsg.obj.errors?.[name] ?? ''
        this.exitOfflineValue = exitMsg.obj.offline?.[name] === true
          ? (exitMsg.obj.exits?.[name] ?? '')
          : ''
      }
      if (poolMsg.success && poolMsg.obj) {
        const nodes = poolMsg.obj.nodes?.length ? poolMsg.obj.nodes : (poolMsg.obj.selected ?? [])
        this.exitNodeHealth = Object.fromEntries(
          nodes.filter(n => n.hostname && n.ip).map(n => [clientExitNodeValue(n), n.health]),
        )
      }
    },
    closeModal() {
      this.stopExitTimers()
      this.updateData(0, false) // reset
      this.$emit('close')
    },
    async saveChanges() {
      if (!this.$props.visible) return
      // A retry after the client saved but the exit did not edits the
      // client that was just created, under its own id.
      const effectiveId = this.$props.id > 0 ? this.$props.id : this.savedId
      // check duplicate name
      const isDuplicateName = Data().checkClientName(effectiveId, this.client.name)
      if (isDuplicateName) return

      // check if delayStart is true and autoReset is false, set expiry to 0
      if (this.client.delayStart && !this.client.autoReset) this.client.expiry = 0

      // save data
      this.loading = true
      this.client.config = updateConfigs(this.clientConfig, this.client.name)
      this.client.links = [
                        ...this.extLinks.filter(l => l.uri != ''),
                        ...this.subLinks.filter(l => l.uri != '')]
      const success = await Data().save("clients", effectiveId == 0 ? "new" : "edit", this.client)
      if (success) {
        // The name as saved: the exit mapping is keyed by it, so a rename
        // in this same edit applies the exit to the new name.
        const savedName = this.client.name
        if (this.savedId == 0) {
          const saved = Data().clients?.find(c => c.name === savedName)
          if (saved?.id) {
            this.savedId = saved.id
            this.client.id = saved.id
          }
        }
        if (!((this.exitLoadFailed || this.exitLoadPending) && !this.exitDirty)) {
          const exitMsg = await HttpUtils.post<ClientExitsReply>('api/setClientExit', { client: savedName, exit: this.exitValue })
          if (!exitMsg.success) {
            // The client itself saved (and was reported as such); only
            // the exit did not. HttpUtils shows the backend error when
            // there is one; say it ourselves when the reply carried no
            // message, so this never reads as a full success.
            if (!exitMsg.msg) {
              push.error({
                title: this.$t('failed'),
                message: this.$t('freeNode.exitLabel'),
              })
            }
            this.loading = false
            // Stay open so the exit can be fixed and retried, unless this
            // was a creation whose id we could not learn: saving again
            // would try to create it twice, so close and let the operator
            // reopen it from the list.
            if (this.$props.id == 0 && this.savedId == 0) this.closeModal()
            return
          }
          this.exitDirty = false
          this.exitLoadFailed = false
          this.exitOfflineValue = exitMsg.obj?.offline?.[savedName] === true ? this.exitValue : ''
          this.exitHealthRaw = exitMsg.obj?.health?.[savedName] ?? this.exitHealthRaw
          // Binding a client to a node that is not ready yet is not a
          // working exit: say it is still connecting (or failed) instead
          // of letting the save read as fully usable.
          const kind = parseClientExit(this.exitValue).kind
          if (kind === 'vpngate-node' || kind === 'vpngate-group') {
            const health = mergeClientExitHealth(
              exitMsg.obj?.health?.[savedName],
              exitMsg.obj?.offline?.[savedName],
              (typeof exitMsg.obj?.error === 'object' ? exitMsg.obj.error?.[savedName] : undefined)
                ?? exitMsg.obj?.errors?.[savedName],
              kind === 'vpngate-node' ? this.exitNodeHealth[this.exitValue] : undefined,
            )
            const notice = setExitNotice(health)
            if (notice === 'connecting') {
              const connecting = connectingDisplay(health, Math.floor(Date.now() / 1000), locale)
              push.warning({
                title: this.$t('freeNode.selectionConnecting'),
                duration: 8000,
                message: connecting
                  ? this.$t(connecting.hintLabelKey, { duration: connecting.remainingText })
                  : undefined,
              })
            } else if (notice === 'failed') {
              push.error({
                title: this.$t('freeNode.selectionFailed'),
                duration: 8000,
                message: shortErrorDisplay(health.error).text
                  || (shortErrorDisplay(health.error).labelKey
                    ? this.$t(shortErrorDisplay(health.error).labelKey as string)
                    : undefined),
              })
            }
          }
        }
        this.closeModal()
      }
      this.loading = false
    },
    setDate(newDate:number){
      this.client.expiry = newDate
    },
    setAllInbounds(){
      this.client.inbounds = this.inboundTags.map(i => i.value).sort()
    },
    shuffle(k?:string) {
      shuffleConfigs(this.clientConfig, k)
    },
    resetUsage(){
      this.client.totalUp = (this.client.totalUp ?? 0) + this.client.up
      this.client.totalDown = (this.client.totalDown ?? 0) + this.client.down
      this.client.up = 0
      this.client.down = 0
    }
  },
}

</script>