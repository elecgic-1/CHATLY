import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { PLAIN_TEXT_EXTENSION_LABELS, tokenizeCodeLine, type CodeToken } from '../../utils/textFilePreview';
import { useLanguage } from '../../contexts/LanguageContext';
import {
  LinkPreviewCard,
  extractFirstPreviewUrl,
  trimTrailingUrlPunctuation,
} from './LinkPreviewCard';

interface FormattedMessageContentProps {
  content: string;
  highlightTerm?: string;
  isMine: boolean;
  currentUsername?: string;
  mentionLookup?: Record<string, { uid: string; displayName: string }>;
  paddingClassName?: string;
  showLinkPreview?: boolean;
}

type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'code'; lang: string; code: string };

const TOKEN_COLORS: Record<CodeToken['kind'], string> = {
  plain: 'text-[#EAEAE5]',
  comment: 'text-[#7F848E] italic',
  string: 'text-[#98C379]',
  keyword: 'text-[#C678DD] font-medium',
  number: 'text-[#D19A66]',
  type: 'text-[#E5C07B]',
  punctuation: 'text-[#89B4FA]',
};

function splitFencedBlocks(raw: string): ContentBlock[] {
  const blocks: ContentBlock[] = [];
  const regex = /```(?:([a-zA-Z0-9_+#.-]+)[ \t]*\r?\n)?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      const before = raw.slice(lastIndex, match.index);
      if (before) blocks.push({ type: 'text', text: before });
    }
    const lang = (match[1] || '').trim();
    const code = (match[2] || '').replace(/\r?\n$/, '');
    blocks.push({ type: 'code', lang, code });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < raw.length) {
    blocks.push({ type: 'text', text: raw.slice(lastIndex) });
  }
  return blocks;
}

function renderWithSearchHighlight(text: string, highlightTerm: string, keyPrefix: string) {
  const trimmed = highlightTerm.trim();
  if (!trimmed) {
    return <React.Fragment key={keyPrefix}>{text}</React.Fragment>;
  }
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matchRegex = new RegExp(`(${escaped})`, 'gi');
  const subParts = text.split(matchRegex);
  const lower = trimmed.toLowerCase();

  return (
    <React.Fragment key={keyPrefix}>
      {subParts.map((sp, j) =>
        sp.toLowerCase() === lower ? (
          <mark key={`${keyPrefix}-h-${j}`} className="rounded px-0.5 bg-amber-300 text-slate-900">
            {sp}
          </mark>
        ) : (
          <React.Fragment key={`${keyPrefix}-t-${j}`}>{sp}</React.Fragment>
        )
      )}
    </React.Fragment>
  );
}

function renderInlineMarkdown(
  text: string,
  highlightTerm: string,
  isMine: boolean,
  currentUsername?: string,
  mentionLookup?: Record<string, { uid: string; displayName: string }>
): React.ReactNode[] {
  const tokenRegex =
    /(https?:\/\/[^\s<>"'`]+|`[^`\n]+`|\*\*[^*\n]+?\*\*|~~[^~\n]+?~~|\*[^*\n]+?\*|@[a-zA-Z0-9._-]{2,32})/g;

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    const token = match[0];
    const start = match.index;

    // Ignore @ inside email addresses (must follow whitespace/start/bracket/quote)
    if (token.startsWith('@') && start > 0 && !/[\s(\[{'".,!?]/.test(text[start - 1])) {
      continue;
    }

    if (start > lastIndex) {
      nodes.push(renderWithSearchHighlight(text.slice(lastIndex, start), highlightTerm, `p-${idx++}`));
    }

    if (/^https?:\/\//i.test(token)) {
      const cleanUrl = trimTrailingUrlPunctuation(token);
      const trailing = token.slice(cleanUrl.length);
      nodes.push(
        <a
          key={`u-${idx++}`}
          href={cleanUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`underline underline-offset-2 break-all ${
            isMine
              ? 'text-white hover:text-white/85'
              : 'text-[#2563EB] dark:text-[#60A5FA] hover:opacity-80'
          }`}
        >
          {cleanUrl}
        </a>
      );
      if (trailing) {
        nodes.push(renderWithSearchHighlight(trailing, highlightTerm, `ut-${idx++}`));
      }
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={`ic-${idx++}`}
          className={`px-1.5 py-0.5 mx-0.5 rounded-md font-mono text-[12.5px] ${
            isMine
              ? 'bg-black/22 text-white border border-white/15'
              : 'bg-[#F0F0EC] dark:bg-[#232320] text-[#D93025] dark:text-[#7DD3FC] border border-[#E4E4E0] dark:border-[#2C2C28]'
          }`}
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={`b-${idx++}`} className="font-semibold">
          {renderWithSearchHighlight(token.slice(2, -2), highlightTerm, `bi-${idx}`)}
        </strong>
      );
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      nodes.push(
        <del key={`s-${idx++}`} className="opacity-80">
          {renderWithSearchHighlight(token.slice(2, -2), highlightTerm, `si-${idx}`)}
        </del>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={`i-${idx++}`} className="italic">
          {renderWithSearchHighlight(token.slice(1, -1), highlightTerm, `ii-${idx}`)}
        </em>
      );
    } else if (token.startsWith('@')) {
      const handle = token.slice(1).toLowerCase();
      const target = mentionLookup?.[handle];
      const mentionsSelf = Boolean(currentUsername && currentUsername.toLowerCase() === handle);
      nodes.push(
        <span
          key={`m-${idx++}`}
          title={target?.displayName || token}
          className={`inline-block rounded-md px-1.5 py-0.2 font-medium ${
            mentionsSelf
              ? isMine
                ? 'bg-white text-[#1D4ED8] font-semibold'
                : 'bg-amber-200/85 dark:bg-amber-500/25 text-amber-950 dark:text-amber-200 font-semibold ring-1 ring-amber-400/40'
              : isMine
                ? 'bg-white/20 text-white'
                : 'bg-[#2563EB]/10 dark:bg-[#60A5FA]/15 text-[#2563EB] dark:text-[#60A5FA]'
          }`}
        >
          {token}
        </span>
      );
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(renderWithSearchHighlight(text.slice(lastIndex), highlightTerm, `p-${idx++}`));
  }

  return nodes;
}

function FencedCodeBlock({ lang, code }: { lang: string; code: string }) {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);

  const normalized = lang.toLowerCase();
  const displayLang =
    PLAIN_TEXT_EXTENSION_LABELS[normalized] || (lang ? lang.toUpperCase() : 'CODE');
  const lines = code.split('\n');

  const handleCopy = () => {
    navigator.clipboard.writeText(code).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="my-1.5 rounded-xl border border-[#2C2C28] bg-[#141413] text-[#EAEAE5] overflow-hidden text-left shadow-xs max-w-full">
      <div className="px-3 py-1.5 bg-[#1D1D1A] border-b border-[#2C2C28] flex items-center justify-between gap-2">
        <span className="text-[11px] font-mono uppercase tracking-wider text-[#9A9A92]">
          {displayLang}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-[#D5D4CE] hover:text-white hover:bg-[#2A2A26] transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-400" />
              <span>{t('chat.copied')}</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              <span>{t('chat.copy')}</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto px-3 py-2.5 text-[12px] leading-5 font-mono">
        <code>
          {lines.map((line, lIdx) => {
            const tokens = tokenizeCodeLine(line, true);
            return (
              <span key={lIdx} className="block">
                {tokens.length === 0 || (tokens.length === 1 && tokens[0].text === '')
                  ? '\u00A0'
                  : tokens.map((tok, tIdx) => (
                      <span key={tIdx} className={TOKEN_COLORS[tok.kind]}>
                        {tok.text}
                      </span>
                    ))}
              </span>
            );
          })}
        </code>
      </pre>
    </div>
  );
}

export function FormattedMessageContent({
  content,
  highlightTerm = '',
  isMine,
  currentUsername,
  mentionLookup,
  paddingClassName = '',
  showLinkPreview = true,
}: FormattedMessageContentProps) {
  const blocks = splitFencedBlocks(content);
  const previewUrl = showLinkPreview ? extractFirstPreviewUrl(content) : null;

  return (
    <div className={`space-y-1 break-words ${paddingClassName}`}>
      {blocks.map((block, idx) =>
        block.type === 'code' ? (
          <FencedCodeBlock key={`code-${idx}`} lang={block.lang} code={block.code} />
        ) : (
          <p key={`txt-${idx}`} className="whitespace-pre-wrap">
            {renderInlineMarkdown(block.text, highlightTerm, isMine, currentUsername, mentionLookup)}
          </p>
        )
      )}
      {previewUrl && <LinkPreviewCard url={previewUrl} isMine={isMine} />}
    </div>
  );
}
