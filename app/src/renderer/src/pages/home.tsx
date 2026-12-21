import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Power, Loader2, Mic, Speaker, Headphones, Library, TriangleAlert, Gauge, Wand2, Cable, ArrowLeftRight, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { VoiceAvatar } from '@/components/voice-avatar'
import { VoiceTestDialog } from '@/components/voice-test-dialog'
import { LevelMeter, Waveform } from '@/components/meters'
import { ParamSlider, ParamSwitch, setParam } from '@/components/param-controls'
import { useStore } from '@/lib/store'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { CATEGORY_LABELS, type DeviceList, type MicEffect, type Preset } from '@/lib/types'
import type { Page } from '@/App'

export const PRESET_LABELS: Record<Preset, string> = { performance: 'Скорость', balanced: 'Баланс', quality: 'Качество' }

const MIC_EFFECTS: Record<MicEffect, string> = { off: "Без эффекта", demon: "Демон", gramophone: "Граммофон", high: "Высокий голос", robot: "Робот", radio: "Рация" }

export function HomePage({ go }: { go: (p: Page, tab?: string) => void }) {
  const { status, activeVoice, levels, toggleEngine, voices } = useStore()
  const [testOpen, setTestOpen] = useState(false)
  const e = status!.engine
  const effect = e.params.mic_effect ?? "off"
  const local = effect !== "off" || e.params.bypass || e.dspOnly
  const running = e.state === 'running'
  const loading = e.state === 'loading'
  const accent = activeVoice?.accent ?? '#8b5cf6'
  const readyCount = voices.filter((v) => v.status === 'ready').length

  return (
    <div className="flex h-full min-h-0">
      {/* ---------------------------------------------------- stage */}
      <section className="relative min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto">
        <div className="relative flex min-h-full flex-col items-center justify-center px-6 py-8 xl:px-10">
          <div
            className="pointer-events-none absolute top-1/3 left-1/2 size-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-40 blur-3xl transition-colors duration-700"
            style={{ background: `radial-gradient(circle, ${running ? accent : '#ffffff'}${running ? '40' : '08'}, transparent 65%)` }}
          />
          {local ? (
            <div className="text-center">
              <div className="mx-auto flex size-44 items-center justify-center rounded-2xl border bg-card"><Mic className="size-12 text-primary" /></div>
              <h1 className="mt-6 text-3xl font-semibold">{e.params.bypass || effect === "off" ? "Обычный голос" : MIC_EFFECTS[effect]}</h1>
              <p className="mt-2 text-sm text-muted-foreground">Твой микрофон, без модели персонажа</p>
            </div>
          ) : activeVoice ? (
            <>
              <VoiceAvatar voice={activeVoice} ring={running} className="size-44 rounded-2xl transition-shadow duration-500" />
              <div className="mt-6 w-full min-w-0 text-center">
                <div className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{activeVoice.franchise}</div>
                <h1 className="mt-1 text-3xl font-semibold tracking-tight break-words">{activeVoice.nameRu}</h1>
                <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                  <Badge variant="secondary" className="font-normal">{CATEGORY_LABELS[activeVoice.category]}</Badge>
                  <Badge variant="secondary" className="font-normal">RVC {activeVoice.checkpoint?.version ?? 'v2'}</Badge>
                  {activeVoice.checkpoint && <Badge variant="secondary" className="font-normal">{activeVoice.checkpoint.sampleRate / 1000} кГц</Badge>}
                </div>
              </div>
            </>
          ) : (
            <div className="text-center">
              <div className="mx-auto flex size-44 items-center justify-center rounded-2xl border border-dashed text-muted-foreground">
                <Library className="size-10" />
              </div>
              <h1 className="mt-6 text-2xl font-semibold tracking-tight">Голос не выбран</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {readyCount ? 'Выберите голос в библиотеке или в списке избранного.' : 'Загрузите хотя бы одну модель в библиотеке голосов.'}
              </p>
              <Button variant="secondary" className="mt-4" onClick={() => go('library')}>Открыть библиотеку</Button>
            </div>
          )}

          <button
            onClick={toggleEngine}
            disabled={!activeVoice && !local && !running && !loading}
            className={cn(
              'group relative mt-8 flex size-20 shrink-0 items-center justify-center rounded-full border transition-all duration-300 disabled:opacity-40',
              running ? 'border-transparent text-background' : 'border-border bg-card text-foreground hover:border-foreground/30',
            )}
            style={running ? { background: accent, boxShadow: `0 0 0 6px ${accent}22, 0 0 40px ${accent}66` } : undefined}
            aria-label={running ? 'Выключить преобразование' : 'Включить преобразование'}
          >
            {loading ? <Loader2 className="size-7 animate-spin" /> : <Power className="size-7" strokeWidth={2.25} />}
          </button>
          <div className="mt-3 min-h-5 w-full text-center text-sm">
            <StateLine />
          </div>
          {(activeVoice || local) && (
            <Button variant="outline" size="sm" className="mt-3" onClick={() => setTestOpen(true)}>
              <ArrowLeftRight className="size-3.5" /> Тест записи (До / После)
            </Button>
          )}

          <div className="mt-6 w-full max-w-xl">
            <Waveform history={running ? levels.output : levels.input} accent={accent} active={running && !e.params.bypass} />
            <div className="mt-4 grid min-w-0 grid-cols-2 gap-4 xl:gap-6">
              <LevelMeter label="Вход (микрофон)" db={running ? e.stats.inputDb : -120} gateDb={e.params.noise_gate_db} />
              <LevelMeter label="Выход (обработанный голос)" db={running ? e.stats.outputDb : -120} />
            </div>
          </div>
        </div>
      </section>

      <VoiceTestDialog open={testOpen} onOpenChange={setTestOpen} />

      {/* ---------------------------------------------------- side panel */}
      <aside className="w-72 shrink-0 border-l bg-card/40 xl:w-80">
        <ScrollArea className="h-full">
          <div className="space-y-6 p-5">
            <QuickSettings />
            <Separator />
            <DevicesSummary go={go} />
            <Separator />
            <Metrics />
          </div>
        </ScrollArea>
      </aside>
    </div>
  )
}

function StateLine() {
  const { status } = useStore()
  const e = status!.engine
  if (e.state === 'error')
    return (
      <span className="flex items-start justify-center gap-1.5 break-words text-destructive">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" /> <span className="min-w-0">{e.error?.slice(0, 90)}</span>
      </span>
    )
  if (e.state === 'loading') return <span className="text-warn">Загрузка модели и прогрев {e.compute === 'cpu' ? 'CPU' : 'устройства вычислений (автовыбор)'}…</span>
  if (e.state !== 'running') return <span className="text-muted-foreground">Преобразование выключено</span>
  if (e.params.bypass || (e.dspOnly && (!e.params.mic_effect || e.params.mic_effect === "off"))) return <span className="text-warn">Звучит ваш обычный голос</span>
  if (e.params.ptt && !e.stats.pttHeld) return <span className="text-muted-foreground">Push-to-Talk: удерживайте клавишу, чтобы говорить</span>
  return <span className="text-live">● В эфире — голос преобразуется</span>
}

function QuickSettings() {
  const { status, activeVoice } = useStore()
  const e = status!.engine
  const p = e.params
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Wand2 className="size-4 text-muted-foreground" /> Преобразование
      </div>
      <label className="block space-y-2 text-sm">
        <span className="font-medium">Эффект микрофона</span>
        <select className="w-full rounded-md border bg-background px-2 py-2" value={p.mic_effect ?? "off"} onChange={(v) => setParam({ mic_effect: v.target.value as MicEffect, ...(v.target.value !== "off" ? { bypass: false } : {}) })}>
          {(Object.keys(MIC_EFFECTS) as MicEffect[]).map((k) => <option key={k} value={k}>{MIC_EFFECTS[k]}</option>)}
        </select>
        <span className="block text-xs text-muted-foreground">Не нужна модель персонажа. Чтобы вернуться к модели после запуска с эффектом, выключите эффект и перезапустите обработку.</span>
      </label>
      <ToggleGroup
        type="single"
        variant="outline"
        className="w-full"
        value={e.preset}
        onValueChange={(v) => v && api.preset(v as Preset).catch((e) => toast.error('Не удалось сменить режим', { description: e.message }))}
      >
        {(Object.keys(PRESET_LABELS) as Preset[]).map((k) => (
          <ToggleGroupItem key={k} value={k} className="flex-1 text-xs">
            {PRESET_LABELS[k]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <ParamSwitch label="Чёткая речь" hint="Для микрофона: мягче переносит тембр и сильнее сохраняет согласные. Отключите, чтобы вернуть профиль голоса." checked={p.clarity_mode} onChange={(v) => setParam({ clarity_mode: v })} />
      <ParamSlider
        label="Тональность"
        hint={activeVoice ? `Рекомендуется для мужского голоса: ${activeVoice.suggestedPitch > 0 ? '+' : ''}${activeVoice.suggestedPitch} полутонов. Для женского голоса — примерно на 12 меньше.` : 'Сдвиг высоты в полутонах'}
        value={p.pitch}
        min={-24}
        max={24}
        step={1}
        format={(v) => `${v > 0 ? '+' : ''}${v} пт`}
        onCommit={(v) => setParam({ pitch: v })}
      />
      {activeVoice && e.hasCustomProfile && (
        <button
          className="-mt-3 flex items-center gap-1.5 text-xs text-primary hover:underline"
          onClick={() => api.resetVoiceProfile().then(() => toast.success('Настройки голоса сброшены')).catch((err) => toast.error('Не удалось сбросить', { description: err.message }))}
        >
          <RotateCcw className="size-3" /> Сбросить личный профиль голоса
        </button>
      )}
      {activeVoice && p.pitch !== activeVoice.suggestedPitch && !e.hasCustomProfile && (
        <button className="-mt-3 text-xs text-primary hover:underline" onClick={() => setParam({ pitch: activeVoice.suggestedPitch })}>
          Сбросить на рекомендуемую ({activeVoice.suggestedPitch > 0 ? '+' : ''}{activeVoice.suggestedPitch})
        </button>
      )}
      <ParamSlider
        label="Index rate"
        disabled={p.clarity_mode}
        hint="Насколько сильно подтягивать тембр к обучающим данным модели (.index). Выше — больше сходства, но возможны артефакты."
        value={p.index_rate}
        min={0}
        max={1}
        step={0.05}
        format={(v) => v.toFixed(2)}
        onCommit={(v) => setParam({ index_rate: v })}
      />
      <ParamSlider
        label="Noise Gate"
        hint="Блоки тише порога не обрабатываются и заглушаются — убирает шум и дыхание в паузах."
        value={p.noise_gate_db}
        min={-80}
        max={-20}
        step={1}
        format={(v) => `${v} dB`}
        onCommit={(v) => setParam({ noise_gate_db: v })}
      />
      <div className="space-y-3.5">
        <ParamSwitch label="Оригинальный голос (Bypass)" hint="Временно пропускает ваш настоящий голос, не останавливая поток." checked={p.bypass} onChange={(v) => setParam({ bypass: v })} />
        <ParamSwitch label="Мониторинг" hint="Слышать обработанный голос в наушниках (устройство мониторинга задаётся в настройках)." checked={p.monitor} onChange={(v) => setParam({ monitor: v })} />
        <ParamSwitch label="Push-to-Talk" hint="Голос передаётся только пока удерживается клавиша PTT (настраивается в разделе «Горячие клавиши»)." checked={p.ptt} onChange={(v) => setParam({ ptt: v })} />
      </div>
    </div>
  )
}

function DevicesSummary({ go }: { go: (p: Page, tab?: string) => void }) {
  const { status } = useStore()
  const [devs, setDevs] = useState<DeviceList | null>(null)
  const d = status!.engine.devices
  useEffect(() => {
    api.devices().then(setDevs).catch(() => {})
  }, [d.input, d.output, d.monitor])
  const name = (list: DeviceList['inputs'] | undefined, id: number | null) => list?.find((x) => x.id === id)?.name ?? 'Не выбрано'
  const out = devs?.outputs.find((x) => x.id === d.output)
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm font-medium">
        <span className="flex items-center gap-2">
          <Speaker className="size-4 text-muted-foreground" /> Устройства
        </span>
        <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => go('settings', 'devices')}>Изменить</Button>
      </div>
      <DeviceRow icon={Mic} label="Микрофон" value={name(devs?.inputs, d.input)} />
      <DeviceRow icon={Cable} label="Вывод" value={name(devs?.outputs, d.output)} warn={!!devs && !out?.isVirtualCable} />
      {status!.engine.params.monitor && <DeviceRow icon={Headphones} label="Мониторинг" value={name(devs?.outputs, d.monitor)} />}
      {devs && !out?.isVirtualCable && (
        <button onClick={() => go('settings', 'virtual')} className="w-full rounded-md border border-warn/30 bg-warn/10 px-3 py-2 text-left text-xs text-warn">
          Вывод идёт не в виртуальный кабель — Discord и игры не услышат голос. Настроить VB-CABLE →
        </button>
      )}
    </div>
  )
}

function DeviceRow({ icon: Icon, label, value, warn }: { icon: typeof Mic; label: string; value: string; warn?: boolean }) {
  return (
    <div className="flex items-start gap-2.5 text-sm">
      <Icon className={cn('mt-0.5 size-4 shrink-0 text-muted-foreground', warn && 'text-warn')} />
      <div className="min-w-0">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="truncate">{value}</div>
      </div>
    </div>
  )
}

function Metrics() {
  const { status } = useStore()
  const s = status!.engine.stats
  const sys = status!.system
  const running = status!.engine.state === 'running'
  const rows: [string, string, string?][] = [
    ['Задержка (оценка)', running ? `${Math.round(s.totalLatencyMs)} мс` : '—', 'Блок захвата + время нейросети + буфер джиттера + буферы драйверов'],
    ['Нейросеть / блок', running ? `${s.inferMsAvg.toFixed(0)} / ${s.blockMs.toFixed(0)} мс` : '—'],
    ['Устройство', s.device ? (s.device.startsWith('cuda') ? 'GPU (CUDA)' : 'CPU') : '—'],
    ['CPU', `${sys.cpu.toFixed(0)}%`],
    ['GPU', sys.gpu ? `${sys.gpu.util}% · ${(sys.gpu.memUsedMb / 1024).toFixed(1)} / ${(sys.gpu.memTotalMb / 1024).toFixed(0)} ГБ` : 'нет данных'],
    ['Пропуски', running ? `${s.inputDrops} вход · ${s.outputUnderruns} выход` : '—', 'Сколько блоков отброшено из-за перегрузки и сколько раз выходу не хватило звука'],
  ]
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Gauge className="size-4 text-muted-foreground" /> Производительность
      </div>
      <dl className="space-y-2">
        {rows.map(([k, v, title]) => (
          <div key={k} className="flex justify-between gap-3 text-xs" title={title}>
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="tabular text-right font-mono">{v}</dd>
          </div>
        ))}
      </dl>
      {running && s.realtimeFactor > 0.85 && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
          Нейросеть едва успевает за реальным временем. Переключитесь в режим «Скорость» или закройте тяжёлые приложения.
        </p>
      )}
    </div>
  )
}
