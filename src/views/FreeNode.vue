<template>
  <v-progress-linear
    v-if="pageLoading"
    indeterminate
    color="primary"
    class="mb-4"
  />
  <v-alert
    v-if="loadError"
    type="error"
    variant="tonal"
    density="compact"
    class="mb-4"
  >
    <div class="d-flex flex-wrap align-center ga-3">
      <span>{{ $t('freeNode.loadFailed') }}: {{ loadError }}</span>
      <v-btn
        size="small"
        variant="outlined"
        :loading="pageLoading"
        @click="loadAll"
      >
        {{ $t('freeNode.retry') }}
      </v-btn>
    </div>
  </v-alert>
  <v-alert
    v-if="actionError"
    type="error"
    variant="tonal"
    density="compact"
    closable
    class="mb-4"
    :text="actionError"
    @click:close="actionError = ''"
  />

  <v-card class="mb-4">
    <v-card-title>{{ $t('pages.freeNode') }}</v-card-title>
    <v-card-text>
      <p class="mb-3">
        {{ $t('freeNode.desc') }}
      </p>
      <div class="text-subtitle-1 font-weight-medium mb-3">
        {{ $t('freeNode.chain') }}
      </div>
      <v-alert
        type="warning"
        variant="tonal"
        density="compact"
        :text="$t('freeNode.failClosed')"
      />
    </v-card-text>
  </v-card>

  <v-skeleton-loader
    v-if="pageLoading && !status && !pool"
    type="card, card"
  />

  <v-card
    v-if="status"
    class="mb-4"
    :loading="switching || registering"
  >
    <v-card-title>{{ $t('freeNode.node') }}</v-card-title>
    <v-card-text>
      <div class="text-subtitle-2 mb-1">
        {{ $t('freeNode.mode') }}
      </div>
      <v-radio-group
        v-model="selectedMode"
        inline
        hide-details
        :disabled="freeBusy"
        @update:model-value="onModeChange"
      >
        <v-radio
          :label="$t('freeNode.modeWg')"
          value="wg"
        />
        <v-radio
          :label="$t('freeNode.modeAwg')"
          value="awg"
        />
        <v-radio
          :label="$t('freeNode.modeMasqueH3')"
          value="masque-h3"
        />
        <v-radio
          :label="$t('freeNode.modeMasqueH2')"
          value="masque-h2"
        />
      </v-radio-group>
      <v-alert
        v-if="!status.mode"
        type="info"
        variant="tonal"
        density="compact"
        class="mt-3"
        :text="$t('freeNode.selectModeFirst')"
      />

      <div class="d-flex flex-wrap align-center ga-2 mt-4">
        <v-chip
          size="small"
          variant="flat"
          :color="status.registered ? 'success' : 'grey'"
        >
          {{ status.registered ? $t('freeNode.registered') : $t('freeNode.notRegistered') }}
        </v-chip>
        <v-chip
          size="small"
          variant="flat"
          :color="status.core_running ? 'success' : 'error'"
        >
          {{ status.core_running ? $t('freeNode.coreRunning') : $t('freeNode.coreStopped') }}
        </v-chip>
        <v-chip
          v-if="status.warp_registered"
          size="small"
          variant="tonal"
          color="primary"
        >
          {{ $t('freeNode.warpProfile') }}
        </v-chip>
        <v-chip
          v-if="status.masque_registered"
          size="small"
          variant="tonal"
          color="primary"
        >
          {{ $t('freeNode.masqueProfile') }}
        </v-chip>
        <v-chip
          v-if="status.tag"
          size="small"
          variant="outlined"
        >
          {{ $t('objects.tag') }}: {{ status.tag }}
        </v-chip>
      </div>

      <div
        v-if="status.profile?.endpoint"
        class="text-body-2 mt-3"
      >
        <span class="text-medium-emphasis">{{ $t('freeNode.endpoint') }}:</span>
        {{ status.profile.endpoint }}
      </div>
      <div
        v-if="profileAddress"
        class="text-body-2 mt-1"
      >
        <span class="text-medium-emphasis">{{ $t('freeNode.address') }}:</span>
        {{ profileAddress }}
      </div>

      <v-row
        align="center"
        class="mt-2"
      >
        <v-col cols="auto">
          <v-btn
            color="primary"
            :loading="registering"
            :disabled="freeBusy"
            @click="register"
          >
            {{ status.registered ? $t('freeNode.reregister') : $t('freeNode.register') }}
          </v-btn>
        </v-col>
        <v-col cols="auto">
          <v-btn
            color="secondary"
            variant="outlined"
            append-icon="mdi-speedometer"
            :loading="testingFree"
            :disabled="freeBusy || !status.mode"
            @click="testFree"
          >
            {{ $t('freeNode.test') }}
          </v-btn>
        </v-col>
      </v-row>

      <v-alert
        v-if="freeTest"
        :type="freeTest.ok ? 'success' : 'error'"
        variant="tonal"
        density="compact"
        class="mt-2"
      >
        <template v-if="freeTest.ok">
          <span v-if="freeTest.exit_ip">{{ $t('freeNode.exitIp') }}: {{ freeTest.exit_ip }}</span>
          <span v-if="freeTest.delay_ms != null"> · {{ $t('freeNode.delay') }}: {{ freeTest.delay_ms }} ms</span>
        </template>
        <template v-else>
          {{ testFailureText(freeTest.error) }}
        </template>
        <div
          v-if="freeTest.tested_at"
          class="text-caption"
        >
          {{ $t('freeNode.lastTest') }}: {{ formatTime(freeTest.tested_at) }}
        </div>
      </v-alert>

      <v-divider class="my-4" />
      <div class="text-subtitle-1 font-weight-medium mb-2">
        {{ $t('freeNode.endpointSelection') }}
      </div>
      <template v-if="status.endpoint">
        <div class="d-flex flex-wrap align-center ga-2">
          <v-chip
            size="small"
            variant="flat"
            :color="status.endpoint.mode === 'manual' ? 'primary' : 'grey'"
          >
            {{ status.endpoint.mode === 'manual' ? $t('freeNode.endpointModeManual') : $t('freeNode.endpointModeAuto') }}
          </v-chip>
          <span
            v-if="status.endpoint.address"
            class="text-body-2"
          >
            <span class="text-medium-emphasis">{{ $t('freeNode.endpoint') }}:</span>
            {{ status.endpoint.address }}
          </span>
        </div>
        <v-alert
          v-if="!status.endpoint.supported"
          type="warning"
          variant="tonal"
          density="compact"
          class="mt-3"
          :text="status.endpoint.note || $t('freeNode.endpointUnsupported')"
        />
        <template v-else>
          <v-alert
            v-if="status.endpoint.note"
            type="info"
            variant="tonal"
            density="compact"
            class="mt-3"
            :text="status.endpoint.note"
          />
          <div class="text-caption text-medium-emphasis mt-3">
            {{ $t('freeNode.scanHint') }}
          </div>
          <v-row
            align="center"
            class="mt-1"
          >
            <v-col cols="auto">
              <v-btn
                color="primary"
                variant="outlined"
                append-icon="mdi-radar"
                :loading="scanning"
                :disabled="endpointBusy"
                @click="scanEndpoints"
              >
                {{ $t('freeNode.scanEndpoints') }}
              </v-btn>
            </v-col>
            <v-col cols="auto">
              <v-btn
                variant="outlined"
                :loading="settingEndpoint"
                :disabled="endpointBusy || status.endpoint.mode === 'auto'"
                @click="setWarpEndpoint('auto')"
              >
                {{ $t('freeNode.restoreAutoEndpoint') }}
              </v-btn>
            </v-col>
          </v-row>
          <v-alert
            v-if="scanError"
            type="error"
            variant="tonal"
            density="compact"
            closable
            class="mt-3"
            @click:close="scanError = ''"
          >
            {{ $t('freeNode.scanFailed') }}: {{ scanError }}
          </v-alert>
          <v-alert
            v-if="scanNote"
            type="info"
            variant="tonal"
            density="compact"
            class="mt-3"
            :text="scanNote"
          />
          <v-table
            v-if="scanCandidates"
            density="compact"
            class="mt-2"
          >
            <thead>
              <tr>
                <th>{{ $t('freeNode.colEndpoint') }}</th>
                <th>{{ $t('freeNode.colLatency') }}</th>
                <th>{{ $t('freeNode.colExitIp') }}</th>
                <th>{{ $t('freeNode.colCurrent') }}</th>
                <th>{{ $t('freeNode.colError') }}</th>
                <th>{{ $t('freeNode.colAction') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="cand in scanCandidates"
                :key="cand.address"
                :class="{ 'current-row': cand.current }"
              >
                <td>{{ cand.address }}</td>
                <td>{{ cand.latency_ms != null ? cand.latency_ms + ' ms' : '-' }}</td>
                <td>{{ cand.exit_ip || '-' }}</td>
                <td>
                  <v-chip
                    v-if="cand.current"
                    size="small"
                    variant="flat"
                    color="primary"
                  >
                    {{ $t('freeNode.colCurrent') }}
                  </v-chip>
                  <template v-else>
                    -
                  </template>
                </td>
                <td>
                  <span
                    v-if="cand.error"
                    class="text-error"
                  >{{ cand.error }}</span>
                  <template v-else>
                    -
                  </template>
                </td>
                <td>
                  <v-btn
                    size="small"
                    variant="tonal"
                    color="primary"
                    :loading="settingEndpoint"
                    :disabled="endpointBusy || !!cand.error"
                    @click="setWarpEndpoint(cand.address)"
                  >
                    {{ $t('freeNode.pinEndpoint') }}
                  </v-btn>
                </td>
              </tr>
              <tr v-if="scanCandidates.length === 0">
                <td
                  colspan="6"
                  class="text-medium-emphasis"
                >
                  {{ $t('noData') }}
                </td>
              </tr>
            </tbody>
          </v-table>
          <v-row
            align="start"
            class="mt-2"
          >
            <v-col
              cols="12"
              sm="6"
              md="4"
            >
              <v-text-field
                v-model="customEndpoint"
                hide-details
                :label="$t('freeNode.customEndpoint')"
                :placeholder="'162.159.192.1:2408'"
                :disabled="endpointBusy"
                @keyup.enter="applyCustomEndpoint"
              />
              <div class="text-caption text-medium-emphasis mt-1">
                {{ $t('freeNode.customEndpointHint') }}
              </div>
            </v-col>
            <v-col cols="auto">
              <v-btn
                color="primary"
                :loading="settingEndpoint"
                :disabled="endpointBusy || !customEndpoint.trim()"
                @click="applyCustomEndpoint"
              >
                {{ $t('freeNode.applyEndpoint') }}
              </v-btn>
            </v-col>
          </v-row>
        </template>
      </template>
      <v-alert
        v-else
        type="warning"
        variant="tonal"
        density="compact"
        :text="$t('freeNode.endpointUnsupported')"
      />
    </v-card-text>
  </v-card>

  <v-card
    v-if="pool"
    class="mb-4"
    :loading="saving || refreshing"
  >
    <v-card-title>{{ $t('freeNode.vpngate') }}</v-card-title>
    <v-card-text>
      <p class="mb-3">
        {{ $t('freeNode.vpngateDesc') }}
      </p>
      <div class="text-subtitle-2 mb-1">
        {{ $t('freeNode.selectionMode') }}
      </div>
      <div class="d-flex flex-wrap align-center ga-3">
        <v-btn-toggle
          v-model="selectionModeUi"
          mandatory
          density="compact"
          color="primary"
          :disabled="poolBusy"
          @update:model-value="onSelectionModeChange"
        >
          <v-btn value="auto">
            {{ $t('freeNode.selectionAuto') }}
          </v-btn>
          <v-btn value="manual">
            {{ $t('freeNode.selectionManual') }}
          </v-btn>
        </v-btn-toggle>
        <span
          v-if="pool.selection && (pool.selection.country || pool.selection.ip)"
          class="text-body-2"
        >
          <span class="text-medium-emphasis">{{ $t('freeNode.currentExit') }}:</span>
          {{ pool.selection.country }} {{ pool.selection.ip }}
        </span>
        <v-chip
          v-if="currentExitNode"
          size="small"
          variant="flat"
          :color="healthDisplay(currentExitNode.health).color"
        >
          <v-progress-circular
            v-if="healthDisplay(currentExitNode.health).spinning"
            indeterminate
            size="12"
            width="2"
            class="mr-1"
          />
          {{ $t(healthDisplay(currentExitNode.health).labelKey) }}
          <template v-if="nodeConnecting(currentExitNode.health)?.elapsedText">
            · {{ $t('freeNode.healthConnectingElapsed', { duration: nodeConnecting(currentExitNode.health)?.elapsedText }) }}
          </template>
          <template v-else-if="normalizeHealth(currentExitNode.health).exitIp">
            · {{ normalizeHealth(currentExitNode.health).exitIp }}
          </template>
        </v-chip>
        <span
          v-if="currentExitNode && nodeConnecting(currentExitNode.health)"
          class="text-caption text-warning"
        >
          {{ $t(nodeConnecting(currentExitNode.health)?.hintLabelKey ?? '', { duration: nodeConnecting(currentExitNode.health)?.remainingText }) }}{{ nodeConnecting(currentExitNode.health)?.failoverError ? `：${nodeConnecting(currentExitNode.health)?.failoverError}` : '' }}
        </span>
        <span
          v-if="currentExitNode && healthDetailDisplay(currentExitNode.health)?.pendingConfirm"
          class="text-caption text-medium-emphasis"
        >
          {{ $t('freeNode.healthPendingConfirm') }}
        </span>
      </div>
      <div class="text-caption text-medium-emphasis mt-1 mb-3">
        {{ selectionModeUi === 'manual' ? $t('freeNode.selectionManualHint') : $t('freeNode.selectionAutoHint') }}
      </div>
      <v-alert
        v-if="pool.selection?.mode === 'manual' && pool.selection.online === false"
        type="error"
        variant="flat"
        density="compact"
        class="mb-4"
        :text="$t('freeNode.selectionOffline', { country: pool.selection.country || '', ip: pool.selection.ip || '' })"
      />
      <v-alert
        v-if="pool.selection?.alert"
        type="error"
        variant="flat"
        density="compact"
        class="mb-4"
        :text="pool.selection.alert"
      />
      <div
        v-if="selectionLastSwitchText"
        class="text-caption text-medium-emphasis mb-3"
      >
        {{ selectionLastSwitchText }}
      </div>
      <v-alert
        v-if="!pool.warp_free_present"
        type="warning"
        variant="tonal"
        density="compact"
        class="mb-4"
        :text="$t('freeNode.warpMissing')"
      />
      <v-alert
        v-if="pool.last_error"
        type="error"
        variant="tonal"
        density="compact"
        class="mb-4"
        :text="pool.last_error"
      />
      <v-alert
        v-if="pool.note"
        type="info"
        variant="tonal"
        density="compact"
        class="mb-4"
        :text="pool.note"
      />

      <v-switch
        v-model="form.enabled"
        color="primary"
        hide-details
        :label="$t('freeNode.enabled')"
        :disabled="poolBusy"
      />
      <v-row class="mt-1">
        <v-col
          cols="12"
          md="6"
        >
          <v-select
            v-model="form.countries"
            multiple
            chips
            clearable
            hide-details
            :items="countryOptions"
            :label="$t('freeNode.countries')"
            :placeholder="$t('freeNode.allCountries')"
            :disabled="poolBusy"
          />
          <div class="text-caption text-medium-emphasis mt-1">
            {{ $t('freeNode.countriesHint') }}
          </div>
        </v-col>
        <v-col
          cols="6"
          md="3"
        >
          <v-text-field
            v-model.number="form.limit"
            type="number"
            min="1"
            hide-details
            :label="$t('freeNode.limit')"
            :disabled="poolBusy"
          />
        </v-col>
        <v-col
          cols="6"
          md="3"
        >
          <v-text-field
            v-model.number="form.refreshHours"
            type="number"
            min="0"
            hide-details
            :label="$t('freeNode.refreshHours')"
            :disabled="poolBusy"
          />
        </v-col>
      </v-row>
      <v-row class="mt-1">
        <v-col
          cols="6"
          md="3"
        >
          <v-text-field
            v-model.number="form.probeIntervalMinutes"
            type="number"
            min="0"
            hide-details
            :label="$t('freeNode.probeInterval')"
            :disabled="poolBusy"
          />
          <div class="text-caption text-medium-emphasis mt-1">
            {{ $t('freeNode.probeIntervalHint') }}
          </div>
        </v-col>
        <v-col
          cols="12"
          md="9"
        >
          <v-switch
            v-model="form.autoFailover"
            color="primary"
            hide-details
            :label="$t('freeNode.autoFailover')"
            :disabled="poolBusy"
          />
          <div class="text-caption text-medium-emphasis mt-1">
            {{ $t('freeNode.autoFailoverHint') }}
          </div>
        </v-col>
      </v-row>

      <v-row
        align="center"
        class="mt-1"
      >
        <v-col cols="auto">
          <v-btn
            color="primary"
            :loading="saving"
            :disabled="poolBusy"
            @click="saveConfig"
          >
            {{ $t('freeNode.saveConfig') }}
          </v-btn>
        </v-col>
        <v-col cols="auto">
          <v-btn
            variant="outlined"
            append-icon="mdi-refresh"
            :loading="refreshing"
            :disabled="poolBusy"
            @click="refreshPool"
          >
            {{ $t('freeNode.refreshPool') }}
          </v-btn>
        </v-col>
        <v-col cols="auto">
          <v-btn
            color="secondary"
            variant="outlined"
            append-icon="mdi-speedometer"
            :loading="testingPool"
            :disabled="poolBusy"
            @click="testPool"
          >
            {{ $t('freeNode.testCurrentExit') }}
          </v-btn>
        </v-col>
        <v-col cols="auto">
          <v-btn
            color="primary"
            variant="tonal"
            append-icon="mdi-radar"
            :loading="startingProbe"
            :disabled="poolBusy || probe.running"
            @click="startProbe"
          >
            {{ $t('freeNode.probeAllSelected') }}
          </v-btn>
        </v-col>
        <v-col
          v-if="probe.running"
          cols="auto"
        >
          <v-btn
            color="error"
            variant="outlined"
            :loading="cancellingProbe"
            :disabled="cancellingProbe"
            @click="cancelProbe"
          >
            {{ $t('freeNode.probeCancel') }}
          </v-btn>
        </v-col>
      </v-row>

      <div
        v-if="probe.running || probe.finishedAt || probe.truncated"
        class="mt-3"
      >
        <div class="d-flex flex-wrap align-center ga-3 text-body-2">
          <span v-if="probe.running">
            {{ $t(probeProgressValue.labelKey, { done: probeProgressValue.done, total: probeProgressValue.total }) }}
          </span>
          <span v-else-if="probe.finishedAt">
            {{ $t('freeNode.probeLastFinished') }}: {{ formatTime(probe.finishedAt) }}
            ({{ probe.done }} / {{ probe.total }})
          </span>
          <span class="text-medium-emphasis">
            {{ $t('freeNode.probeSummary', {
              ready: healthCounts.ready,
              failed: healthCounts.failed,
              connecting: healthCounts.connecting,
              untested: healthCounts.untested,
            }) }}
          </span>
        </div>
        <v-progress-linear
          v-if="probe.running"
          :model-value="probePercentValue"
          :indeterminate="probeProgressValue.total <= 0"
          color="primary"
          height="8"
          rounded
          class="mt-2"
        />
        <v-alert
          v-if="probe.truncated"
          type="warning"
          variant="tonal"
          density="compact"
          class="mt-2"
          :text="$t('freeNode.probeTruncated', { total: probe.total })"
        />
      </div>

      <div class="d-flex flex-wrap align-center ga-2 mt-3">
        <v-chip
          size="small"
          variant="tonal"
        >
          {{ $t('freeNode.poolTotal') }}: {{ pool.total }}
        </v-chip>
        <v-chip
          size="small"
          variant="tonal"
        >
          {{ $t('freeNode.selectedCount') }}: {{ pool.selected.length }}
        </v-chip>
        <v-chip
          size="small"
          variant="flat"
          :color="pool.materialized ? 'success' : 'grey'"
        >
          {{ pool.materialized ? $t('freeNode.materialized') : $t('freeNode.notMaterialized') }}
        </v-chip>
        <v-chip
          v-if="pool.exit_tag"
          size="small"
          variant="outlined"
        >
          {{ $t('objects.tag') }}: {{ pool.exit_tag }}
        </v-chip>
        <span class="text-body-2 text-medium-emphasis">
          {{ $t('freeNode.lastRefresh') }}:
          {{ pool.last_refresh > 0 ? formatTime(pool.last_refresh) : $t('freeNode.neverRefreshed') }}
        </span>
      </div>

      <v-alert
        v-if="testingPool"
        type="info"
        variant="tonal"
        density="compact"
        class="mt-3"
      >
        <div class="d-flex align-center ga-3">
          <v-progress-circular
            indeterminate
            size="18"
            width="2"
          />
          <span>{{ $t('freeNode.testWaiting') }}</span>
        </div>
      </v-alert>
      <v-alert
        v-if="poolTest"
        :type="poolTest.ok ? 'success' : testCategoryDisplay(poolTest).color === 'warning' ? 'warning' : 'error'"
        variant="tonal"
        density="compact"
        class="mt-3"
      >
        <template v-if="poolTest.ok">
          <span v-if="poolTest.exit_ip">{{ $t('freeNode.exitIp') }}: {{ poolTest.exit_ip }}</span>
          <span v-if="(poolTest.latency_ms ?? poolTest.delay_ms) != null"> · {{ $t('freeNode.delay') }}: {{ poolTest.latency_ms ?? poolTest.delay_ms }} ms</span>
        </template>
        <template v-else>
          {{ $t(testCategoryDisplay(poolTest).labelKey) }}{{ errorSuffix(poolTest.error) }}
        </template>
        <div
          v-if="poolTest.tested_at"
          class="text-caption"
        >
          {{ $t('freeNode.lastTest') }}: {{ formatTime(poolTest.tested_at) }}
        </div>
      </v-alert>

      <div class="text-caption text-medium-emphasis mt-4 mb-1">
        {{ $t('freeNode.classNote') }}
      </div>
      <div class="d-flex flex-wrap align-center ga-3 mb-1">
        <span class="text-body-2">
          {{ $t('freeNode.poolShowing', { shown: poolRows.length, total: poolTotal }) }}
          <template v-if="form.countries.length && !showAllCountries">
            · {{ $t('freeNode.poolSelectedCountries', { countries: form.countries.join(', ') }) }}
          </template>
          <template v-else>
            · {{ $t('freeNode.allCountries') }}
          </template>
        </span>
        <v-switch
          v-model="showAllCountries"
          color="primary"
          density="compact"
          hide-details
          :label="$t('freeNode.showAllCountries')"
          :disabled="!form.countries.length"
        />
      </div>
      <v-alert
        v-if="keptOutsideRows.length"
        type="warning"
        variant="tonal"
        density="compact"
        class="mb-2"
        :text="$t('freeNode.currentExitOutsideFilter', { country: keptOutsideRows[0].country_long || keptOutsideRows[0].country_short, ip: keptOutsideRows[0].ip })"
      />
      <div class="d-flex flex-wrap align-center ga-3 mb-2">
        <v-btn-toggle
          v-model="healthFilter"
          mandatory
          density="compact"
          color="primary"
        >
          <v-btn value="all">
            {{ $t('freeNode.filterAll') }} ({{ healthCounts.all }})
          </v-btn>
          <v-btn value="ready">
            {{ $t('freeNode.healthReady') }} ({{ healthCounts.ready }})
          </v-btn>
          <v-btn value="failed">
            {{ $t('freeNode.healthFailed') }} ({{ healthCounts.failed }})
          </v-btn>
          <v-btn value="connecting">
            {{ $t('freeNode.healthConnecting') }} ({{ healthCounts.connecting }})
          </v-btn>
          <v-btn value="untested">
            {{ $t('freeNode.healthUnknown') }} ({{ healthCounts.untested }})
          </v-btn>
        </v-btn-toggle>
        <v-select
          v-model="healthSort"
          hide-details
          density="compact"
          class="health-sort"
          :items="healthSortItems"
          :label="$t('freeNode.sortLabel')"
        />
      </div>
      <v-alert
        v-if="!keptOutsideRows.length && currentExitHidden"
        type="warning"
        variant="tonal"
        density="compact"
        class="mb-2"
        :text="$t('freeNode.currentExitNotInTable', { country: pool.selection?.country || '', ip: pool.selection?.ip || '' })"
      />
      <v-table
        v-if="displayRows.length > 0"
        density="compact"
      >
        <thead>
          <tr>
            <th>{{ $t('freeNode.colCountry') }}</th>
            <th>{{ $t('freeNode.colIp') }}</th>
            <th>{{ $t('freeNode.colStatus') }}</th>
            <th>{{ $t('freeNode.colPing') }}</th>
            <th>{{ $t('freeNode.colSpeed') }}</th>
            <th>{{ $t('freeNode.colClass') }}</th>
            <th>{{ $t('freeNode.colOperator') }}</th>
            <th>{{ $t('freeNode.colTag') }}</th>
            <th>{{ $t('freeNode.colRealTest') }}</th>
            <th>{{ $t('freeNode.colAction') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="node in displayRows"
            :key="(node.id ?? node.hostname) + '|' + node.ip"
            :class="{
              'current-row': isCurrentExit(node),
              'bound-row': isBoundExit(node),
              'ready-row': normalizeHealth(node.health).state === 'ready',
            }"
          >
            <td>{{ node.country_long }} ({{ node.country_short }})</td>
            <td>
              {{ node.ip }}
              <v-chip
                v-if="isCurrentExit(node)"
                size="small"
                variant="flat"
                color="primary"
                class="ml-1"
              >
                {{ $t('freeNode.currentExit') }}
              </v-chip>
              <v-chip
                v-if="isBoundExit(node)"
                size="small"
                variant="flat"
                color="secondary"
                class="ml-1"
              >
                {{ $t('freeNode.boundExit') }}
              </v-chip>
              <v-chip
                v-if="keptOutsideRows.includes(node)"
                size="small"
                variant="tonal"
                color="warning"
                class="ml-1"
              >
                {{ $t('freeNode.outsideSelectedCountries') }}
              </v-chip>
              <div
                v-if="node.hostname"
                class="text-caption text-medium-emphasis"
              >
                {{ node.hostname }}
              </div>
            </td>
            <td>
              <v-chip
                size="small"
                :variant="isUsedExit(node) ? 'flat' : 'tonal'"
                :color="healthDisplay(node.health).color"
              >
                <v-progress-circular
                  v-if="healthDisplay(node.health).spinning"
                  indeterminate
                  size="12"
                  width="2"
                  class="mr-1"
                />
                {{ $t(healthDisplay(node.health).labelKey) }}
                <template v-if="nodeConnecting(node.health)?.elapsedText">
                  · {{ $t('freeNode.healthConnectingElapsed', { duration: nodeConnecting(node.health)?.elapsedText }) }}
                </template>
              </v-chip>
              <div
                v-if="nodeConnecting(node.health)"
                class="text-caption text-warning"
              >
                {{ $t(nodeConnecting(node.health)?.hintLabelKey ?? '', { duration: nodeConnecting(node.health)?.remainingText }) }}{{ nodeConnecting(node.health)?.failoverError ? `：${nodeConnecting(node.health)?.failoverError}` : '' }}
              </div>
              <v-chip
                v-if="normalizeHealth(node.health).stale && normalizeHealth(node.health).state !== 'ready'"
                size="small"
                variant="tonal"
                color="warning"
                class="ml-1"
              >
                {{ $t('freeNode.healthStale') }}
              </v-chip>
              <div
                v-if="normalizeHealth(node.health).state === 'ready' && (normalizeHealth(node.health).exitIp || normalizeHealth(node.health).latencyMs != null)"
                class="text-caption text-medium-emphasis"
              >
                {{ normalizeHealth(node.health).exitIp }}<template v-if="normalizeHealth(node.health).latencyMs != null">
                  · {{ normalizeHealth(node.health).latencyMs }} ms
                </template>
              </div>
              <div
                v-if="healthDetailDisplay(node.health) && (healthDetailDisplay(node.health)?.tone === 'muted' || healthDetailDisplay(node.health)?.text)"
                class="text-caption"
                :class="{
                  'text-medium-emphasis': healthDetailDisplay(node.health)?.tone === 'muted',
                  'text-warning': healthDetailDisplay(node.health)?.tone === 'warning',
                  'text-error': healthDetailDisplay(node.health)?.tone === 'error',
                }"
              >
                <template v-if="healthDetailDisplay(node.health)?.tone === 'muted'">
                  {{ $t(healthDetailDisplay(node.health)?.labelKey ?? '') }}
                </template>
                <template v-else>
                  {{ healthDetailDisplay(node.health)?.text }}
                </template>
              </div>
              <div
                v-if="normalizeHealth(node.health).lastCheck != null"
                class="text-caption text-medium-emphasis"
              >
                {{ $t('freeNode.healthLastCheck') }}: {{ formatTime(normalizeHealth(node.health).lastCheck as string | number) }}
              </div>
            </td>
            <td>{{ node.ping }} ms</td>
            <td>{{ formatSpeed(node.speed) }}</td>
            <td>
              <v-chip
                size="small"
                variant="flat"
                :color="classColor(node.class)"
              >
                {{ $t(classLabelKey(node.class)) }}
              </v-chip>
              <div
                v-if="node.class_reason"
                class="text-caption text-medium-emphasis"
              >
                {{ node.class_reason }}
              </div>
            </td>
            <td>{{ node.operator }}</td>
            <td>{{ node.tag || '-' }}</td>
            <td>
              <template v-if="nodeTests[node.tag]?.ok">
                <span class="text-success">{{ $t(testCategoryDisplay(nodeTests[node.tag]).labelKey) }}</span>
                {{ nodeTests[node.tag].exit_ip }} · {{ nodeTests[node.tag].latency_ms ?? nodeTests[node.tag].delay_ms }} ms
              </template>
              <v-tooltip
                v-else-if="nodeTests[node.tag]"
                location="top"
                :text="nodeTestTooltip(nodeTests[node.tag])"
              >
                <template #activator="{ props }">
                  <span
                    v-bind="props"
                    :class="testCategoryDisplay(nodeTests[node.tag]).color === 'warning' ? 'text-warning' : 'text-error'"
                  >{{ $t(testCategoryDisplay(nodeTests[node.tag]).labelKey) }}</span>
                </template>
              </v-tooltip>
              <template v-else>
                -
              </template>
            </td>
            <td>
              <div class="d-flex flex-wrap ga-1">
                <v-btn
                  size="small"
                  variant="tonal"
                  color="primary"
                  :loading="selectingNodeId !== '' && String(node.id ?? '') === selectingNodeId"
                  :disabled="poolBusy || node.id == null || (isCurrentExit(node) && pool.selection?.mode === 'manual')"
                  @click="setSelection('manual', node.id)"
                >
                  {{ $t('freeNode.setAsExit') }}
                </v-btn>
                <v-btn
                  size="small"
                  variant="text"
                  append-icon="mdi-speedometer"
                  :loading="testingNodeKey === nodeKey(node)"
                  :disabled="poolBusy || probe.running || testingNodeKey !== ''"
                  @click="testNodeRow(node)"
                >
                  {{ $t('freeNode.testNodeRow') }}
                </v-btn>
              </div>
            </td>
          </tr>
        </tbody>
      </v-table>
      <div
        v-else
        class="text-body-2 text-medium-emphasis"
      >
        {{ poolRows.length && healthFilter !== 'all'
          ? $t('freeNode.noNodesInFilter')
          : (allPoolRows.length && form.countries.length && !showAllCountries ? $t('freeNode.noNodesInCountries') : $t('noData')) }}
      </div>
    </v-card-text>
  </v-card>
</template>

<script lang="ts" setup>
import { i18n } from '@/locales'
import { Ref, computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import HttpUtils from '@/plugins/httputil'
import { clientExitNodeValue, filterPoolNodes, parseClientExit } from '@/plugins/exitSelection'
import {
  anyConnecting,
  connectingDisplay,
  healthDetailDisplay,
  healthDisplay,
  normalizeHealth,
  setExitNotice,
  shortErrorDisplay,
  testCategoryDisplay,
  type NodeHealthRaw,
  type NodeTestRaw,
} from '@/plugins/exitHealth'
import {
  countByHealth,
  extractProbe,
  filterByHealth,
  probePercent,
  probeProgress,
  sortByHealth,
  IDLE_PROBE,
  type HealthFilter,
  type HealthSort,
  type VpnGateProbe,
  type VpnGateProbeRaw,
} from '@/plugins/vpnGateProbe'
import { normalizeLastSwitch, switchReasonLabelKey, type LastSwitchRaw } from '@/plugins/clientExitStatus'
import { push } from 'notivue'

type FreeNodeMode = '' | 'wg' | 'awg' | 'masque-h3' | 'masque-h2'
type NodeClass = 'residential' | 'datacenter' | 'unknown'

// One connectivity test, as api/testFreeNode and api/testVpnGate answer it and
// as the status endpoints remember the last one. tested_at arrives either as
// unix seconds or as a date string, depending on the endpoint.
interface TestResult {
  ok: boolean
  // Why a test failed, when the backend classifies it: 'ok' | 'timeout' |
  // 'auth_failed' | 'unreachable' | 'error'. Absent on older backends.
  category?: string
  exit_ip?: string
  latency_ms?: number
  delay_ms?: number
  error?: string
  tested_at?: string | number
}

interface FreeNodeProfile {
  kind: string
  device_id?: string
  ipv4?: string
  ipv6?: string
  endpoint?: string
  updated_at?: string | number
}

// What api/getFreeNode answers, and what registerWarp / setFreeNodeMode
// answer with after changing it.
// WARP endpoint pinning, as getFreeNode reports it in `endpoint`.
// supported=false means this mode cannot pin an endpoint; note says why.
interface WarpEndpoint {
  mode: 'auto' | 'manual'
  address?: string
  supported: boolean
  note?: string
}

interface WarpEndpointCandidate {
  address: string
  latency_ms?: number | null
  exit_ip?: string
  error?: string
  current: boolean
}

// What api/scanWarpEndpoints answers. Scanning dials every candidate, so it
// can take tens of seconds.
interface WarpEndpointScan {
  candidates: WarpEndpointCandidate[]
  mode: string
  note?: string
}

interface FreeNodeStatus {
  tag: string
  mode: FreeNodeMode
  core_running: boolean
  registered: boolean
  warp_registered: boolean
  masque_registered: boolean
  profile?: FreeNodeProfile
  endpoint?: WarpEndpoint
  last_test?: TestResult
}

interface VpnGateConfig {
  enabled: boolean
  countries: string[]
  limit: number
  refresh_hours: number
  // Scheduled batch probe interval in minutes (0 = off) and automatic
  // same-country failover. Absent on older backends.
  probe_interval_minutes?: number
  auto_failover?: boolean
}

// One selected VPN Gate server. speed is in bits per second, ping in ms;
// class is the backend's heuristic guess, class_reason says why.
// How the VPN Gate exit node is chosen, as getVpnGatePool reports it in
// `selection`. Manual pins one node: online=false means that node has left
// the pool, and traffic stops instead of failing over.
interface VpnGateSelection {
  mode: 'auto' | 'manual'
  node_id?: string | number
  ip?: string
  country?: string
  online: boolean
  // Health of the node serving as exit, when the backend reports it here
  // rather than only on the pool row.
  health?: NodeHealthRaw
  // Most recent automatic same-country failover of the manual pick,
  // and the fail-closed alert while it is dead but unreplaced.
  last_switch?: LastSwitchRaw | null
  alert?: string
}

interface VpnGateNode {
  id?: string | number
  // True on the node currently serving as the exit.
  selected?: boolean
  hostname: string
  ip: string
  country_long: string
  country_short: string
  ping: number
  speed: number
  sessions: number
  operator: string
  score: number
  class: NodeClass
  class_reason: string
  tag: string
  // Whether this node's tunnel actually carries traffic yet. Absent on
  // older backends: shown as unknown, never as usable.
  health?: NodeHealthRaw
}

// What api/getVpnGatePool answers, and what refreshVpnGate /
// setVpnGateConfig answer with after changing it. last_refresh is unix
// seconds, 0 when the pool was never refreshed.
interface VpnGatePool {
  config: VpnGateConfig
  total: number
  countries: Record<string, number>
  // Full pool for manual picking; older backends only send selected.
  nodes?: VpnGateNode[]
  selected: VpnGateNode[]
  last_refresh: number
  last_error?: string
  warp_free_present: boolean
  exit_tag: string
  materialized: boolean
  note?: string
  selection?: VpnGateSelection
  class_note: string
  last_test?: TestResult
  // Batch probe summary: progress while running, plus the scheduled
  // interval / failover setting. Absent on older backends.
  probe?: VpnGateProbeRaw
}

const loading: Ref = inject('loading') ?? ref(false)
const pageLoading = ref(false)
const loadError = ref('')
const actionError = ref('')

const status = ref<FreeNodeStatus | null>(null)
const selectedMode = ref<FreeNodeMode>('')
const freeTest = ref<TestResult | null>(null)
const switching = ref(false)
const registering = ref(false)
const testingFree = ref(false)
const scanning = ref(false)
const settingEndpoint = ref(false)
const customEndpoint = ref('')
const scanCandidates = ref<WarpEndpointCandidate[] | null>(null)
const scanNote = ref('')
const scanError = ref('')
const endpointBusy = computed((): boolean => scanning.value || settingEndpoint.value || switching.value || registering.value)
const freeBusy = computed((): boolean => switching.value || registering.value || testingFree.value || settingEndpoint.value)

const pool = ref<VpnGatePool | null>(null)
const poolTest = ref<TestResult | null>(null)
const form = ref({
  enabled: false,
  countries: [] as string[],
  limit: 10,
  refreshHours: 12,
  probeIntervalMinutes: 0,
  // Automatic failover defaults on unless the backend says otherwise.
  autoFailover: true,
})
const saving = ref(false)
const refreshing = ref(false)
const testingPool = ref(false)
// Batch probe of every node in the selected countries, and the row
// currently being real-tested on its own ('' = none).
const probe = ref<VpnGateProbe>({ ...IDLE_PROBE })
const startingProbe = ref(false)
const cancellingProbe = ref(false)
const testingNodeKey = ref('')
const healthFilter = ref<HealthFilter>('all')
const healthSort = ref<HealthSort>('readyFirst')
const nodeTests = ref<Record<string, { ok: boolean, category?: string, exit_ip?: string, latency_ms?: number, delay_ms?: number, error?: string }>>({})
const selectingExit = ref(false)
const selectingNodeId = ref('')
// The toggle's position. It can sit on 'manual' before any node is pinned
// (the operator still has to pick a row), so it is kept apart from
// pool.selection.mode and re-synced whenever the pool is re-read.
const selectionModeUi = ref<'auto' | 'manual'>('auto')
const poolBusy = computed((): boolean => saving.value || refreshing.value || testingPool.value || startingProbe.value || selectingExit.value)
// The row serving as exit right now: the backend marks it selected, and in
// manual mode it is also the pinned node_id.
const isCurrentExit = (node: VpnGateNode): boolean => {
  if (node.selected) return true
  const selection = pool.value?.selection
  return selection?.mode === 'manual'
    && selection.node_id != null
    && node.id != null
    && String(selection.node_id) === String(node.id)
}
// Pool nodes pinned as some client's exit ('vpngate:<hostname>|<ip>' in
// api/getClientExits). Their health matters as much as the current exit's,
// so their rows are marked and their status chip is not toned down.
const boundExitValues = ref<Set<string>>(new Set())
const isBoundExit = (node: VpnGateNode): boolean => boundExitValues.value.has(clientExitNodeValue(node))
const isUsedExit = (node: VpnGateNode): boolean => isCurrentExit(node) || isBoundExit(node)
// Manual-exit failover state, as selection.last_switch/alert report
// it: the switch line mirrors the Clients page wording.
const selectionLastSwitchText = computed((): string => {
  const last = normalizeLastSwitch(pool.value?.selection?.last_switch)
  if (!last) return ''
  let text = i18n.global.t('freeNode.autoSwitched', {
    from: last.fromLabel || '?',
    to: last.toLabel || '?',
  })
  if (last.at != null) text += ` · ${new Date(last.at).toLocaleString()}`
  if (last.reason) {
    const key = switchReasonLabelKey(last.reason)
    text += ` · ${key ? i18n.global.t(key) : last.reason}`
  }
  return text
})
const currentExitNode = computed((): VpnGateNode | null =>
  allPoolRows.value.find(isCurrentExit)
  ?? (pool.value?.selection?.health
    ? ({ health: pool.value.selection.health } as VpnGateNode)
    : null))
// Manual picking is from the whole pool, not just the materialised few.
const allPoolRows = computed((): VpnGateNode[] => pool.value?.nodes?.length ? pool.value.nodes : (pool.value?.selected ?? []))
// The table follows the country selection in the form (live, before saving):
// only nodes in the selected countries show, all of them when none are
// selected. The current exit node is exempt — it stays pinned at the top
// even from an unselected country, so its status and test result are never
// hidden by the filter. "Show all countries" lifts the filter entirely.
const showAllCountries = ref(false)
const filteredPool = computed(() => showAllCountries.value
  ? { rows: allPoolRows.value, keptOutside: [] as VpnGateNode[] }
  : filterPoolNodes(allPoolRows.value, form.value.countries, isCurrentExit))
const poolRows = computed((): VpnGateNode[] => filteredPool.value.rows)
// Status filter + sort on top of the country filter. The current exit
// stays pinned first whatever the sort, so its status is never buried;
// usable nodes are highlighted and, with the default sort, on top.
const healthCounts = computed(() => countByHealth(poolRows.value))
const displayRows = computed((): VpnGateNode[] => {
  const rows = sortByHealth(filterByHealth(poolRows.value, healthFilter.value), healthSort.value)
  const current = rows.filter(isCurrentExit)
  return current.length ? [...current, ...rows.filter(node => !isCurrentExit(node))] : rows
})
const healthSortItems = computed((): { title: string, value: HealthSort }[] => [
  { title: i18n.global.t('freeNode.sortReadyFirst'), value: 'readyFirst' },
  { title: i18n.global.t('freeNode.sortDefault'), value: 'default' },
  { title: i18n.global.t('freeNode.sortLatency'), value: 'latency' },
  { title: i18n.global.t('freeNode.sortLastCheck'), value: 'lastCheck' },
])
// Tick driving the connecting elapsed / failover countdown text in
// the current-exit chip and the status column, so "连接中" always
// shows how long it has waited and when the automatic same-country
// switch is due. Runs at 1s only while a node is connecting (watch
// next to the health polling below).
const nowSeconds = ref(Math.floor(Date.now() / 1000))
const nodeConnecting = (health: NodeHealthRaw | undefined) =>
  connectingDisplay(health, nowSeconds.value, i18n.global.locale.value)
const probePercentValue = computed((): number => probePercent(probe.value))
const probeProgressValue = computed(() => probeProgress(probe.value))
// Error text is shown short: a known failure is already named by its
// category label, so only an unmapped short reason is appended; the raw
// long English error never reaches the page.
const errorSuffix = (error?: string): string => {
  const text = shortErrorDisplay(error).text
  return text ? `: ${text}` : ''
}
const testFailureText = (error?: string): string => {
  const short = shortErrorDisplay(error)
  const label = short.labelKey ? i18n.global.t(short.labelKey) : i18n.global.t('freeNode.testFailed')
  return short.text ? `${label}: ${short.text}` : label
}
const nodeTestTooltip = (test: NodeTestRaw): string =>
  shortErrorDisplay(test.error).text || i18n.global.t(testCategoryDisplay(test).labelKey)
const nodeKey = (node: VpnGateNode): string => String(node.id ?? `${node.hostname}|${node.ip}`)
const keptOutsideRows = computed((): VpnGateNode[] => filteredPool.value.keptOutside)
const poolTotal = computed((): number => Math.max(pool.value?.total ?? 0, allPoolRows.value.length))
// Picking countries again means "show me these": a leftover show-all from
// an earlier selection must not keep the whole pool on screen.
watch(() => form.value.countries, () => { showAllCountries.value = false }, { deep: true })
// A manually pinned node that is not in the table at all (it has left the
// pool): the offline alert above says traffic stops; this says where the
// node went, so its absence from the table is not read as "no exit set".
const currentExitHidden = computed((): boolean =>
  pool.value?.selection?.mode === 'manual'
  && !poolRows.value.some(isCurrentExit))

const profileAddress = computed((): string => {
  const profile = status.value?.profile
  if (!profile) return ''
  return [profile.ipv4, profile.ipv6].filter((addr): addr is string => !!addr).join(' / ')
})

// Country choices come from the pool itself, biggest first, with the count
// shown. A country picked earlier but absent from the current pool stays in
// the list so it does not silently vanish from the form.
const countryOptions = computed((): { title: string, value: string }[] => {
  const counts = new Map<string, number>(Object.entries(pool.value?.countries ?? {}))
  for (const code of form.value.countries) {
    if (!counts.has(code)) counts.set(code, 0)
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([code, count]) => ({ title: count > 0 ? `${code} (${count})` : code, value: code }))
})

onMounted(() => {
  loadAll()
  document.addEventListener('visibilitychange', onVisibilityChange)
})

onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onVisibilityChange)
  stopHealthPolling()
  stopProbePolling()
})

// Which pool nodes clients are pinned to. Best-effort: a failure only
// loses the "bound to a client" marks, never the page.
const loadBoundExits = async () => {
  const msg = await HttpUtils.get<{ exits?: Record<string, string> }>('api/getClientExits')
  if (msg.success && msg.obj) {
    boundExitValues.value = new Set(
      Object.values(msg.obj.exits ?? {}).filter(v => parseClientExit(v).kind === 'vpngate-node'),
    )
  }
}

const toastSuccess = (key: string) => {
  push.success({
    title: i18n.global.t('success'),
    duration: 5000,
    message: i18n.global.t(key),
  })
}

const applyStatus = (data: FreeNodeStatus) => {
  status.value = data
  selectedMode.value = data.mode
  if (data.last_test) freeTest.value = data.last_test
}

// The form is only (re)filled from the saved config on load and on save, so a
// manual pool refresh never throws away edits the user has not saved yet.
const applyPool = (data: VpnGatePool, syncForm: boolean) => {
  pool.value = data
  selectionModeUi.value = data.selection?.mode ?? 'auto'
  if (data.last_test) poolTest.value = data.last_test
  const summary = extractProbe(data)
  if (summary) {
    probe.value = summary
    if (summary.running) scheduleProbePolling()
  }
  if (syncForm) {
    form.value = {
      enabled: data.config.enabled,
      countries: [...(data.config.countries ?? [])],
      limit: data.config.limit,
      refreshHours: data.config.refresh_hours,
      // Config wins, then the probe summary, then the defaults
      // (interval off, failover on).
      probeIntervalMinutes: data.config.probe_interval_minutes
        ?? summary?.intervalMinutes
        ?? 0,
      autoFailover: data.config.auto_failover ?? summary?.autoFailover ?? true,
    }
  }
}

const loadAll = async () => {
  pageLoading.value = true
  loading.value = true
  loadError.value = ''
  loadBoundExits()
  const [freeMsg, poolMsg] = await Promise.all([
    HttpUtils.get<FreeNodeStatus>('api/getFreeNode'),
    HttpUtils.get<VpnGatePool>('api/getVpnGatePool'),
  ])
  const errors: string[] = []
  if (freeMsg.success && freeMsg.obj) {
    applyStatus(freeMsg.obj)
  } else if (freeMsg.msg) {
    errors.push(freeMsg.msg)
  }
  if (poolMsg.success && poolMsg.obj) {
    applyPool(poolMsg.obj, true)
  } else if (poolMsg.msg) {
    errors.push(poolMsg.msg)
  }
  loadError.value = errors.join('; ')
  pageLoading.value = false
  loading.value = false
  refreshProbeState()
}

// Switching or registering the free node changes whether the VPN Gate exit
// has its WARP hop, so the pool status (warp_free_present, materialized) is
// re-read afterwards without touching the form.
const reloadPool = async () => {
  const msg = await HttpUtils.get<VpnGatePool>('api/getVpnGatePool')
  if (msg.success && msg.obj) applyPool(msg.obj, false)
}

// While a used node is still connecting, re-read the pool every few
// seconds so "connecting" turns into "ready"/"failed" on its own. The
// same re-read carries selection.last_switch/alert, so an automatic
// failover past the deadline (and the replacement node connecting)
// shows up without a manual reload. Only while the page is visible
// and something is actually connecting; one timer at a time, cleared
// on unmount.
const HEALTH_POLL_MS = 5000
let healthPollTimer: ReturnType<typeof setTimeout> | null = null
let healthPollInFlight = false
const hasConnecting = computed((): boolean =>
  anyConnecting(allPoolRows.value)
  || normalizeHealth(pool.value?.selection?.health).state === 'connecting')
const stopHealthPolling = () => {
  if (healthPollTimer != null) {
    clearTimeout(healthPollTimer)
    healthPollTimer = null
  }
}
const scheduleHealthPolling = () => {
  stopHealthPolling()
  if (!hasConnecting.value || document.visibilityState !== 'visible') return
  healthPollTimer = setTimeout(async () => {
    healthPollTimer = null
    if (healthPollInFlight) {
      scheduleHealthPolling()
      return
    }
    healthPollInFlight = true
    await reloadPool()
    healthPollInFlight = false
    scheduleHealthPolling()
  }, HEALTH_POLL_MS)
}
const onVisibilityChange = () => scheduleHealthPolling()
watch(hasConnecting, scheduleHealthPolling)
// 1s tick for the elapsed/countdown text while connecting; the 5s
// poll above refreshes the underlying health (and any failover).
let connectingTickTimer: ReturnType<typeof setInterval> | null = null
watch(hasConnecting, (connecting) => {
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
onBeforeUnmount(() => {
  if (connectingTickTimer != null) clearInterval(connectingTickTimer)
})

const onModeChange = async (value: unknown) => {
  if (typeof value !== 'string' || value === '') return
  const mode = value as FreeNodeMode
  if (!status.value || mode === status.value.mode) return
  actionError.value = ''
  switching.value = true
  const msg = await HttpUtils.post<FreeNodeStatus>('api/setFreeNodeMode', { mode })
  switching.value = false
  if (msg.success && msg.obj) {
    applyStatus(msg.obj)
    toastSuccess('freeNode.switchSuccess')
    reloadPool()
  } else {
    // Roll the radio back to the mode the backend still has; HttpUtils has
    // already toasted the error, and it is repeated inline as well.
    selectedMode.value = status.value.mode
    actionError.value = msg.msg
  }
}

const register = async () => {
  actionError.value = ''
  registering.value = true
  const msg = await HttpUtils.post<FreeNodeStatus>('api/registerWarp', {})
  registering.value = false
  if (msg.success && msg.obj) {
    applyStatus(msg.obj)
    toastSuccess('freeNode.registerSuccess')
    reloadPool()
  } else {
    actionError.value = msg.msg
  }
}

const runTest = async (url: string, busy: Ref<boolean>, result: Ref<TestResult | null>, timeout?: number) => {
  actionError.value = ''
  busy.value = true
  const msg = await HttpUtils.post<TestResult>(url, {}, timeout ? { timeout } : {})
  busy.value = false
  if (msg.success && msg.obj) {
    result.value = msg.obj
    if (msg.obj.ok) toastSuccess('freeNode.testSuccess')
  } else {
    result.value = { ok: false, error: msg.msg, tested_at: new Date().toISOString() }
  }
}

const testFree = () => runTest('api/testFreeNode', testingFree, freeTest)
// The backend waits for the tunnel to become ready (up to ~45s) before
// answering, so the request gets a longer timeout than the default and
// the UI shows a waiting state instead of an instant failure.
const testPool = () => runTest('api/testVpnGate', testingPool, poolTest, 90000)

// Batch probe: the backend dials every node in the selected countries
// in the background and records ready/failed per node, so the table
// status can be read (and a node picked) without testing one by one.
// Progress is polled while it runs; the pool is re-read alongside so
// statuses fill in live, and once more when it finishes.
const PROBE_POLL_MS = 2500
let probePollTimer: ReturnType<typeof setTimeout> | null = null
let probePollInFlight = false
let probeWasRunning = false
let probeCancelRequested = false
const stopProbePolling = () => {
  if (probePollTimer != null) {
    clearTimeout(probePollTimer)
    probePollTimer = null
  }
}
const applyProbe = (next: VpnGateProbe) => {
  const finished = probeWasRunning && !next.running
  probe.value = next
  probeWasRunning = next.running
  if (next.running) {
    scheduleProbePolling()
  } else {
    stopProbePolling()
    if (finished) {
      push.success({
        title: i18n.global.t(
          probeCancelRequested ? 'freeNode.probeCancelled' : 'freeNode.probeDone',
          { done: next.done, total: next.total },
        ),
        duration: 5000,
      })
      probeCancelRequested = false
      reloadPool()
    }
  }
}
const scheduleProbePolling = () => {
  stopProbePolling()
  if (!probe.value.running) return
  probePollTimer = setTimeout(async () => {
    probePollTimer = null
    if (probePollInFlight) {
      scheduleProbePolling()
      return
    }
    probePollInFlight = true
    const msg = await HttpUtils.get<unknown>('api/getVpnGateProbe')
    const next = msg.success ? extractProbe(msg.obj) : null
    if (next) {
      // Re-read the pool too, so ready/failed statuses appear as the
      // probe reaches each node instead of only at the end.
      await reloadPool()
      applyProbe(next)
    } else {
      // A failed poll (or an older backend without the endpoint) must
      // not spin forever: keep the last known state and stop.
      probeWasRunning = probe.value.running
      if (msg.success) probe.value = { ...probe.value, running: false }
    }
    probePollInFlight = false
  }, PROBE_POLL_MS)
}
// One read of the probe state, for page load: a scheduled probe may
// already be running, and its progress belongs on screen.
const refreshProbeState = async () => {
  const msg = await HttpUtils.get<unknown>('api/getVpnGateProbe')
  if (!msg.success) return
  const next = extractProbe(msg.obj)
  if (next) applyProbe(next)
}
const startProbe = async () => {
  actionError.value = ''
  startingProbe.value = true
  // The countries in the form are what the button promises to test,
  // saved or not; a backend that only probes its saved selection
  // ignores the field.
  const msg = await HttpUtils.post<unknown>('api/startVpnGateProbe', {
    countries: form.value.countries.join(','),
  })
  startingProbe.value = false
  if (msg.success) {
    const next = extractProbe(msg.obj)
    if (next) {
      applyProbe(next)
    } else {
      // No summary in the reply: assume it started and let polling
      // report the real progress.
      applyProbe({ ...probe.value, running: true, done: 0, finishedAt: null })
      refreshProbeState()
    }
  } else {
    actionError.value = msg.msg
  }
}
const cancelProbe = async () => {
  actionError.value = ''
  cancellingProbe.value = true
  const msg = await HttpUtils.post<unknown>('api/cancelVpnGateProbe', {})
  cancellingProbe.value = false
  if (msg.success) {
    probeCancelRequested = true
    const next = extractProbe(msg.obj)
    if (next) {
      applyProbe(next)
    } else {
      refreshProbeState()
    }
  } else {
    actionError.value = msg.msg
  }
}

// Per-node real dial, kept as a row button: the table ping is the
// official list's value, so a node is dialled through its own
// endpoint tag to see whether it actually carries traffic through
// WARP. The node is named in the request; a backend that only tests
// the selected set answers for all of them and this row's result is
// picked out — no result for the row means it is not active yet.
const testNodeRow = async (node: VpnGateNode) => {
  actionError.value = ''
  testingNodeKey.value = nodeKey(node)
  const msg = await HttpUtils.post<unknown>('api/testVpnGateNodes', {
    node_id: node.id ?? '',
    tag: node.tag ?? '',
    hostname: node.hostname,
    ip: node.ip,
  }, { timeout: 90000 })
  testingNodeKey.value = ''
  if (msg.success && msg.obj) {
    const results = (Array.isArray(msg.obj) ? msg.obj : [msg.obj]) as Array<{
      tag: string, ok: boolean, category?: string, exit_ip?: string,
      latency_ms?: number, delay_ms?: number, error?: string,
    }>
    if (!Array.isArray(msg.obj) && results[0] && !results[0].tag && node.tag) {
      results[0] = { ...results[0], tag: node.tag }
    }
    const mine = results.find(r => r.tag && r.tag === node.tag)
    if (results.length && !mine) {
      actionError.value = i18n.global.t('freeNode.testNodeUnavailable')
    }
    nodeTests.value = {
      ...nodeTests.value,
      ...Object.fromEntries(results.filter(r => r.tag).map(r => [r.tag, r])),
    }
    reloadPool()
  } else {
    actionError.value = msg.msg
  }
}

const saveConfig = async () => {
  if (!pool.value) return
  actionError.value = ''
  // A cleared or nonsensical number field falls back to the saved value
  // instead of posting NaN to the backend.
  const limit = Number.isFinite(form.value.limit) && form.value.limit >= 1
    ? Math.floor(form.value.limit)
    : pool.value.config.limit
  const refreshHours = Number.isFinite(form.value.refreshHours) && form.value.refreshHours >= 0
    ? Math.floor(form.value.refreshHours)
    : pool.value.config.refresh_hours
  const probeIntervalMinutes = Number.isFinite(form.value.probeIntervalMinutes)
    && form.value.probeIntervalMinutes >= 0
    ? Math.floor(form.value.probeIntervalMinutes)
    : (pool.value.config.probe_interval_minutes ?? 0)
  form.value.limit = limit
  form.value.refreshHours = refreshHours
  form.value.probeIntervalMinutes = probeIntervalMinutes
  saving.value = true
  const msg = await HttpUtils.post<VpnGatePool>('api/setVpnGateConfig', {
    enabled: form.value.enabled ? 'true' : 'false',
    countries: form.value.countries.join(','),
    limit,
    refresh_hours: refreshHours,
    probe_interval_minutes: probeIntervalMinutes,
    auto_failover: form.value.autoFailover ? 'true' : 'false',
  })
  saving.value = false
  if (msg.success && msg.obj) {
    applyPool(msg.obj, true)
    toastSuccess('freeNode.saveSuccess')
  } else {
    actionError.value = msg.msg
  }
}

const refreshPool = async () => {
  actionError.value = ''
  refreshing.value = true
  const msg = await HttpUtils.post<VpnGatePool>('api/refreshVpnGate', {})
  refreshing.value = false
  if (msg.success && msg.obj) {
    applyPool(msg.obj, false)
    toastSuccess('freeNode.refreshSuccess')
  } else {
    actionError.value = msg.msg
  }
}

// Pin one pool node as the exit, or hand selection back to automatic. The
// reply is the refreshed pool when the backend sends one; otherwise the
// pool is re-read so selection/selected always come from the backend.
const setSelection = async (mode: 'auto' | 'manual', nodeId?: string | number) => {
  actionError.value = ''
  selectingExit.value = true
  selectingNodeId.value = mode === 'manual' && nodeId != null ? String(nodeId) : ''
  const data: Record<string, string | number> = { mode }
  if (mode === 'manual' && nodeId != null) data.node_id = nodeId
  const msg = await HttpUtils.post<VpnGatePool>('api/setVpnGateSelection', data)
  selectingExit.value = false
  selectingNodeId.value = ''
  if (msg.success) {
    if (msg.obj && Array.isArray(msg.obj.selected) && msg.obj.config) {
      applyPool(msg.obj, false)
    } else {
      await reloadPool()
    }
    // Setting the exit is not the same as it being usable: a node that
    // is still connecting (or already failed) must not read as success.
    const health = currentExitNode.value?.health ?? pool.value?.selection?.health
    const notice = mode === 'manual' || health ? setExitNotice(health) : 'ready'
    if (notice === 'ready') {
      toastSuccess('freeNode.selectionSuccess')
    } else if (notice === 'failed') {
      const reason = normalizeHealth(health).error
      push.error({
        title: i18n.global.t('freeNode.selectionFailed'),
        duration: 8000,
        message: reason || undefined,
      })
    } else {
      const connecting = connectingDisplay(health, Math.floor(Date.now() / 1000), i18n.global.locale.value)
      push.warning({
        title: i18n.global.t('freeNode.selectionConnecting'),
        duration: 8000,
        message: connecting
          ? i18n.global.t(connecting.hintLabelKey, { duration: connecting.remainingText })
          : undefined,
      })
    }
    scheduleHealthPolling()
  } else {
    selectionModeUi.value = pool.value?.selection?.mode ?? 'auto'
    actionError.value = msg.msg
  }
}

// Flipping to manual alone pins nothing — a row still has to be picked — so
// only flipping back to automatic talks to the backend.
const onSelectionModeChange = (value: unknown) => {
  if (value === 'auto' && pool.value?.selection?.mode === 'manual') {
    setSelection('auto')
  }
}

const reloadStatus = async () => {
  const msg = await HttpUtils.get<FreeNodeStatus>('api/getFreeNode')
  if (msg.success && msg.obj) applyStatus(msg.obj)
}

// Scanning dials every candidate endpoint and can take tens of seconds;
// give it a generous timeout instead of the browser default.
const scanEndpoints = async () => {
  scanError.value = ''
  scanNote.value = ''
  scanning.value = true
  const msg = await HttpUtils.post<WarpEndpointScan>('api/scanWarpEndpoints', {}, { timeout: 180000 })
  scanning.value = false
  if (msg.success && msg.obj) {
    scanCandidates.value = msg.obj.candidates ?? []
    scanNote.value = msg.obj.note ?? ''
  } else {
    scanError.value = msg.msg || i18n.global.t('freeNode.scanFailed')
  }
}

// Pin an endpoint address, or 'auto' to hand endpoint choice back. The
// reply may be the whole free-node status, just the endpoint object, or
// nothing — re-read the status in the last case.
const setWarpEndpoint = async (address: string) => {
  actionError.value = ''
  settingEndpoint.value = true
  const msg = await HttpUtils.post<FreeNodeStatus | WarpEndpoint>('api/setWarpEndpoint', { address })
  settingEndpoint.value = false
  if (msg.success) {
    const obj = msg.obj as unknown as (FreeNodeStatus & WarpEndpoint) | null
    if (obj && 'core_running' in obj) {
      applyStatus(obj)
    } else if (obj && 'supported' in obj && status.value) {
      status.value = { ...status.value, endpoint: obj }
    } else {
      await reloadStatus()
    }
    if (address !== 'auto' && scanCandidates.value) {
      scanCandidates.value = scanCandidates.value.map(c => ({ ...c, current: c.address === address }))
    }
    toastSuccess('freeNode.endpointSuccess')
    reloadPool()
  } else {
    actionError.value = msg.msg
  }
}

const applyCustomEndpoint = () => {
  const address = customEndpoint.value.trim()
  const match = /^(?:\[[0-9a-fA-F:]+\]|[^\s:]+):(\d{1,5})$/.exec(address)
  const port = match ? Number(match[1]) : 0
  if (!match || port < 1 || port > 65535) {
    actionError.value = i18n.global.t('freeNode.invalidEndpoint')
    return
  }
  setWarpEndpoint(address)
}

const formatTime = (value: string | number): string => {
  const locale = i18n.global.locale.value.replace('zh', 'zh-')
  const date = typeof value === 'number'
    ? new Date(value < 1e12 ? value * 1000 : value)
    : new Date(value)
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString(locale)
}

const formatSpeed = (bps: number): string => `${(bps / 1e6).toFixed(1)} Mbps`

const classColor = (nodeClass: NodeClass): string => {
  switch (nodeClass) {
    case 'residential': return 'success'
    case 'datacenter': return 'grey'
    default: return 'warning'
  }
}

const classLabelKey = (nodeClass: NodeClass): string => {
  switch (nodeClass) {
    case 'residential': return 'freeNode.classResidential'
    case 'datacenter': return 'freeNode.classDatacenter'
    default: return 'freeNode.classUnknown'
  }
}
</script>

<style scoped>
/* Highlight for the row currently serving as exit / current endpoint.
   Theme-relative so it stays readable in dark mode. */
.current-row {
  background: rgba(var(--v-theme-primary), 0.12);
}
.bound-row {
  background: rgba(var(--v-theme-secondary), 0.10);
}
.current-row.bound-row {
  background: rgba(var(--v-theme-primary), 0.16);
}
/* Usable nodes stand out so one can be picked straight from the
   status column; the current/bound highlights win over it. */
.ready-row {
  background: rgba(var(--v-theme-success), 0.08);
}
.current-row.ready-row,
.bound-row.ready-row {
  background: rgba(var(--v-theme-primary), 0.12);
}
.health-sort {
  max-width: 200px;
}
</style>
