import React from 'react';

const INLINE_TOKEN_RE =
  /(\*\*[^*]+\*\*|`[^`]+`|\[C\d+\]|https?:\/\/[^\s)>,]+|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;

function renderInline(text, onCitationClick, keyPrefix = 'in') {
  const parts = String(text || '').split(INLINE_TOKEN_RE);
  return parts.map((part, i) => {
    const key = `${keyPrefix}_${i}`;
    if (!part) return null;

    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={key} className="font-semibold text-[#181816]">
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={key}
          className="font-mono-tech text-[12.5px] px-1.5 py-0.5 rounded bg-[#efeee7] border border-[#d6d5cb] text-[#181816]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    if (/^\[C\d+\]$/.test(part)) {
      const ref = part.slice(1, -1);
      return (
        <button
          key={key}
          type="button"
          onClick={() => onCitationClick?.(ref)}
          title={`Jump to cited snippet ${ref}`}
          className="inline-flex items-center font-mono-tech text-[10.5px] font-semibold px-1.5 py-0.5 mx-0.5 rounded bg-[#f4f2d1] hover:bg-[#dcd455] border border-[#c2b83e] hover:border-[#181816] text-[#181816] align-baseline transition-colors cursor-pointer"
        >
          {ref}
        </button>
      );
    }

    if (/^https?:\/\//.test(part)) {
      return (
        <a
          key={key}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="underline decoration-[#9b9a90] hover:decoration-[#181816] underline-offset-2 text-[#181816] font-medium break-all"
        >
          {part}
        </a>
      );
    }

    if (/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(part)) {
      return (
        <a
          key={key}
          href={`mailto:${part}`}
          className="underline decoration-[#9b9a90] hover:decoration-[#181816] underline-offset-2 text-[#181816] font-medium break-all"
        >
          {part}
        </a>
      );
    }

    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

function isTableDivider(line) {
  return /^\|?[\s:-]+\|[\s|:-]+\|?$/.test(line.trim());
}

function splitTableRow(line) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

export default function RichAnswer({ text, onCitationClick }) {
  const rawLines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];

  let i = 0;
  while (i < rawLines.length) {
    const line = rawLines[i].trim();
    if (!line) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (line.startsWith('```')) {
      const codeLines = [];
      i += 1;
      while (i < rawLines.length && !rawLines[i].trim().startsWith('```')) {
        codeLines.push(rawLines[i]);
        i += 1;
      }
      i += 1;
      blocks.push({ type: 'code', content: codeLines.join('\n') });
      continue;
    }

    // Markdown table
    if (
      line.includes('|') &&
      i + 1 < rawLines.length &&
      isTableDivider(rawLines[i + 1])
    ) {
      const headers = splitTableRow(line);
      const rows = [];
      i += 2;
      while (i < rawLines.length && rawLines[i].trim().includes('|')) {
        rows.push(splitTableRow(rawLines[i]));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Heading
    if (/^#{1,3}\s+/.test(line)) {
      blocks.push({ type: 'heading', text: line.replace(/^#{1,3}\s+/, '') });
      i += 1;
      continue;
    }

    // Bullet list
    if (/^[-*•]\s+/.test(line)) {
      const items = [];
      while (i < rawLines.length && /^[-*•]\s+/.test(rawLines[i].trim())) {
        items.push(rawLines[i].trim().replace(/^[-*•]\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Numbered list
    if (/^\d+[.)]\s+/.test(line)) {
      const items = [];
      while (i < rawLines.length && /^\d+[.)]\s+/.test(rawLines[i].trim())) {
        items.push(rawLines[i].trim().replace(/^\d+[.)]\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Regular paragraph
    blocks.push({ type: 'p', text: line });
    i += 1;
  }

  return (
    <div className="space-y-2.5 text-[14.5px] leading-[1.62] text-[#181816]">
      {blocks.map((block, bIdx) => {
        if (block.type === 'heading') {
          return (
            <h4 key={bIdx} className="text-[14px] font-semibold tracking-tight text-[#181816] pt-1">
              {renderInline(block.text, onCitationClick, `h${bIdx}`)}
            </h4>
          );
        }

        if (block.type === 'code') {
          return (
            <pre
              key={bIdx}
              className="font-mono-tech text-[12px] bg-[#181816] text-[#f6f5f0] rounded-xl p-3.5 overflow-x-auto leading-relaxed"
            >
              <code>{block.content}</code>
            </pre>
          );
        }

        if (block.type === 'table') {
          return (
            <div key={bIdx} className="overflow-x-auto rounded-xl border border-[#d6d5cb] bg-[#fcfcf9]">
              <table className="w-full text-left border-collapse text-[12.5px]">
                <thead className="bg-[#efeee7] border-b border-[#d6d5cb]">
                  <tr>
                    {block.headers.map((h, hi) => (
                      <th key={hi} className="px-3 py-2 font-semibold text-[#181816] whitespace-nowrap">
                        {renderInline(h, onCitationClick, `th${bIdx}_${hi}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e6e5dc]">
                  {block.rows.map((r, ri) => (
                    <tr key={ri}>
                      {r.map((cell, ci) => (
                        <td key={ci} className="px-3 py-2 text-[#181816] align-top">
                          {renderInline(cell, onCitationClick, `td${bIdx}_${ri}_${ci}`)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        if (block.type === 'ul') {
          return (
            <ul key={bIdx} className="space-y-1.5">
              {block.items.map((item, ii) => (
                <li key={ii} className="flex items-start gap-2.5 pl-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#181816] mt-[9px] shrink-0" />
                  <span className="flex-1 min-w-0">
                    {renderInline(item, onCitationClick, `ul${bIdx}_${ii}`)}
                  </span>
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === 'ol') {
          return (
            <ol key={bIdx} className="space-y-1.5">
              {block.items.map((item, ii) => (
                <li key={ii} className="flex items-start gap-2.5 pl-0.5">
                  <span className="font-mono-tech text-[11px] font-semibold text-[#181816] bg-[#f4f2d1] border border-[#c2b83e] rounded px-1.5 py-0.5 mt-0.5 shrink-0">
                    {ii + 1}
                  </span>
                  <span className="flex-1 min-w-0">
                    {renderInline(item, onCitationClick, `ol${bIdx}_${ii}`)}
                  </span>
                </li>
              ))}
            </ol>
          );
        }

        return (
          <p key={bIdx} className="break-words">
            {renderInline(block.text, onCitationClick, `p${bIdx}`)}
          </p>
        );
      })}
    </div>
  );
}
