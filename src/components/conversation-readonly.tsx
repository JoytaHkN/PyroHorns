/**
 * Un mensaje de una conversación guardada del Taller, solo para leer y copiar: sin editar, reenviar ni permitir nada.
 * Lo usa la pantalla «taller-leer»; el chat en vivo tiene sus propias filas (`taller-chat.tsx`).
 */
import { linuxState } from '@pyrohorns/llama/src/terminal';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import type { AgentItem } from '@/lib/agent-chat';
import { ImageThumb, FileChip, ThumbRow } from '@/components/attachment-thumbs';
import { Glass } from '@/components/glass';
import { Markdown } from '@/components/markdown';
import { ImagenesDeRespuesta } from './imagenes-respuesta';
import { Action, ReplyActions, TimeStamp, useCopy } from '@/components/message-actions';
import { T } from '@/components/text';
import { hostPath, isImageFile, splitAttachments } from '@/lib/attachments';
import { firstThought } from '@/lib/process-steps';
import { usePalette } from '@/theme/use-palette';

const STATUS = { running: 'En curso…', ask: 'Esperaba tu permiso', done: 'Hecho', error: 'Falló', denied: 'No permitido' };

/** Mensaje del usuario: su texto y sus adjuntos (las fotos se ven; el resto, como archivo), con copiar y la hora. */
function UserMessage({ item, path }: { item: Extract<AgentItem, { kind: 'user' }>; path: string }) {
  const copy = useCopy();
  const shown = useMemo(() => splitAttachments(item.text), [item.text]);
  return (
    <View style={{ alignSelf: 'flex-end', alignItems: 'flex-end', maxWidth: '100%', gap: 2 }}>
      <Glass fire style={{ maxWidth: '100%', borderRadius: 20, borderBottomRightRadius: 6, paddingHorizontal: 12, paddingVertical: 8 }}>
        {shown.body ? <T selectable leading={1.47}>{shown.body}</T> : null}
        {shown.files.length ? (
          <ThumbRow topGap={!!shown.body}>
            {shown.files.map((f) => {
              const name = f.split('/').pop() ?? f;
              const url = `file://${hostPath(path, linuxState('debian').workspace)}/${f}`;
              return isImageFile(name) ? <ImageThumb key={f} url={url} name={name} /> : <FileChip key={f} name={name} />;
            })}
          </ThumbRow>
        ) : null}
      </Glass>
      <View style={{ flexDirection: 'row', gap: 2 }}>
        <Action icon="copy" label="Copiar mensaje" onPress={() => copy(shown.body || item.text, 'Mensaje copiado')} />
        <View style={{ justifyContent: 'center' }}><TimeStamp at={item.at} /></View>
      </View>
    </View>
  );
}

/** Razonamiento del agente: plegado; al tocar se despliega y se puede seleccionar. */
function Thinking({ text }: { text: string }) {
  const pal = usePalette();
  const gist = useMemo(() => firstThought(text), [text]);
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 4 }}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel={`Razonamiento. Toca para ${open ? 'ocultar' : 'ver'}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}
      >
        <T size={13} tone="muted">{`✦ Razonó · ${open ? 'ocultar' : 'ver'}`}</T>
      </Pressable>
      {!open && gist ? <T size={12} tone="muted" numberOfLines={2}>{`💭 ${gist}`}</T> : null}
      {open ? (
        <View style={{ borderLeftWidth: 2, borderLeftColor: pal.line, paddingLeft: 10 }}>
          <T size={12} tone="muted" selectable leading={1.5}>{text}</T>
        </View>
      ) : null}
    </View>
  );
}

/** Herramienta que usó el agente: plegada (nombre y estado); al tocar, el detalle y la salida completos, seleccionables. */
function ToolCard({ item }: { item: Extract<AgentItem, { kind: 'tool' }> }) {
  const pal = usePalette();
  const copy = useCopy();
  const [open, setOpen] = useState(false);
  const name = item.name === 'Task' || item.name === 'Agent' ? '🤖 Subagente' : item.name;
  return (
    <Glass style={{ borderRadius: 14, padding: 10, gap: 6 }}>
      <Pressable onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <T size={13} weight="semibold" style={{ flex: 1 }}>{`${name} · ${STATUS[item.status]}`}</T>
        <T size={12} tone="muted">{open ? '⌃' : '›'}</T>
      </Pressable>
      {item.detail ? <T size={12} weight="mono" selectable numberOfLines={open ? 40 : 2}>{item.detail}</T> : null}
      {open && item.steps?.length ? (
        <View style={{ gap: 2, borderLeftWidth: 2, borderColor: pal.line, paddingLeft: 8 }}>
          {item.steps.map((step, i) => (
            <T key={i} size={11} tone="muted" selectable>{step}</T>
          ))}
        </View>
      ) : null}
      {open && item.output ? (
        <>
          <T size={12} tone="muted" selectable>{item.output}</T>
          <Pressable onPress={() => copy(item.output ?? '', 'Salida copiada')} accessibilityRole="button" accessibilityLabel="Copiar la salida" hitSlop={8} style={{ alignSelf: 'flex-end' }}>
            <T size={11} weight="semibold">Copiar salida</T>
          </Pressable>
        </>
      ) : null}
      {!open && item.output ? <T size={11} tone="muted">Toca para ver la salida</T> : null}
    </Glass>
  );
}

export function ReadOnlyItem({ item, path }: { item: AgentItem; path: string }) {
  if (item.kind === 'user') return <UserMessage item={item} path={path} />;
  if (item.kind === 'text') {
    return (
      <View style={{ gap: 2 }}>
        <Markdown text={item.text} selectable />
        <ImagenesDeRespuesta text={item.text} path={path} />
        <ReplyActions text={item.text} at={item.at} />
      </View>
    );
  }
  if (item.kind === 'thinking') return <Thinking text={item.text} />;
  if (item.kind === 'note') return <T size={13} tone="muted" selectable>{item.text}</T>;
  return <ToolCard item={item} />;
}
