import React from "react";
import katex from "katex";

interface MathTextProps {
  text: string;
  className?: string;
}

const CURRENCY_PREFIX_RE = /(R|US|CAD)\$$/;

function renderInlineFormatting(segment: string, keyPrefix: string): React.ReactNode[] {
  // Split inline code, bold, and italic cleanly
  const tokenRe = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRe.exec(segment)) !== null) {
    if (match.index > lastIndex) {
      parts.push(segment.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={`${keyPrefix}-c-${idx++}`}
          className="rounded bg-zinc-800/90 px-1.5 py-0.5 font-mono text-[0.85em] text-zinc-200"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={`${keyPrefix}-b-${idx++}`} className="font-semibold text-zinc-100">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push(
        <em key={`${keyPrefix}-i-${idx++}`} className="italic text-zinc-300">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = tokenRe.lastIndex;
  }
  if (lastIndex < segment.length) {
    parts.push(segment.slice(lastIndex));
  }
  return parts;
}

function renderKatexSafe(expr: string, displayMode: boolean, key: string): React.ReactNode {
  try {
    const html = katex.renderToString(expr.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
    });
    if (displayMode) {
      return <div key={key} className="my-1.5 overflow-x-auto text-zinc-200" dangerouslySetInnerHTML={{ __html: html }} />;
    }
    return <span key={key} className="inline-block align-middle text-zinc-200" dangerouslySetInnerHTML={{ __html: html }} />;
  } catch {
    return (
      <code key={key} className="rounded bg-zinc-800 px-1 py-0.5 font-mono text-xs text-zinc-300">
        {expr}
      </code>
    );
  }
}

export const MathText: React.FC<MathTextProps> = ({ text, className = "" }) => {
  // Split display math $$...$$ first
  const blocks = text.split(/(\$\$[\s\S]+?\$\$)/g);

  return (
    <span className={className}>
      {blocks.map((block, bIdx) => {
        if (block.startsWith("$$") && block.endsWith("$$") && block.length > 4) {
          return renderKatexSafe(block.slice(2, -2), true, `dm-${bIdx}`);
        }

        // Parse inline $...$ carefully avoiding currency like R$ 3.000 or US$ 20.000
        const nodes: React.ReactNode[] = [];
        let cursor = 0;
        let inlineIdx = 0;

        while (cursor < block.length) {
          const open = block.indexOf("$", cursor);
          if (open === -1) {
            nodes.push(...renderInlineFormatting(block.slice(cursor), `t-${bIdx}-${inlineIdx++}`));
            break;
          }

          const beforeSlice = block.slice(0, open + 1);
          const nextChar = block[open + 1] ?? "";
          if (CURRENCY_PREFIX_RE.test(beforeSlice) || nextChar === " " || nextChar === "") {
            nodes.push(...renderInlineFormatting(block.slice(cursor, open + 1), `t-${bIdx}-${inlineIdx++}`));
            cursor = open + 1;
            continue;
          }

          const close = block.indexOf("$", open + 1);
          if (close === -1) {
            nodes.push(...renderInlineFormatting(block.slice(cursor), `t-${bIdx}-${inlineIdx++}`));
            break;
          }

          const expr = block.slice(open + 1, close);
          // Avoid false math if it spans a huge prose sentence with spaces at ends or looks like money
          if (!expr || expr.startsWith(" ") || expr.endsWith(" ") || /^\d[\d.,]*$/.test(expr)) {
            nodes.push(...renderInlineFormatting(block.slice(cursor, open + 1), `t-${bIdx}-${inlineIdx++}`));
            cursor = open + 1;
            continue;
          }

          if (open > cursor) {
            nodes.push(...renderInlineFormatting(block.slice(cursor, open), `t-${bIdx}-${inlineIdx++}`));
          }
          nodes.push(renderKatexSafe(expr, false, `im-${bIdx}-${inlineIdx++}`));
          cursor = close + 1;
        }

        return <React.Fragment key={`blk-${bIdx}`}>{nodes}</React.Fragment>;
      })}
    </span>
  );
};
