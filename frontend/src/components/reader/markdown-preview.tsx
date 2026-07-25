'use client';

type MarkdownPreviewProps = {
  content?: string | null;
};

function inlineMarkdown(text: string) {
  const parts = text.split(/(!\[[^\]]*]\([^)]+\)|\[[^\]]+]\([^)]+\)|`[^`]+`|~~[^~]+~~|\*\*[^*]+\*\*|\*[^*]+\*)/g);

  return parts.map((part, index) => {
    const image = part.match(/^!\[([^\]]*)]\(([^)]+)\)$/);
    if (image) {
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={index}
          src={image[2]}
          alt={image[1]}
          className="my-4 max-h-[520px] rounded-md border object-contain"
        />
      );
    }
    const link = part.match(/^\[([^\]]+)]\(([^)]+)\)$/);
    if (link) {
      return (
        <a key={index} href={link[2]} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-4">
          {link[1]}
        </a>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={index} className="rounded bg-muted px-1 py-0.5 text-sm">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('~~') && part.endsWith('~~')) {
      return <del key={index}>{part.slice(2, -2)}</del>;
    }
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return <em key={index}>{part.slice(1, -1)}</em>;
    }
    return part;
  });
}

export function MarkdownPreview({ content }: MarkdownPreviewProps) {
  const blocks = (content ?? '').trim().split(/\n{2,}/);

  return (
    <div className="space-y-4 text-base leading-8 text-foreground [&_*]:break-words">
      {blocks.map((block, index) => {
        const trimmed = block.trim();
        const lines = trimmed.split('\n');

        if (trimmed.startsWith('```')) {
          const code = trimmed.replace(/^```\w*\n?/, '').replace(/\n?```$/, '');
          return (
            <pre key={index} className="overflow-auto rounded-md bg-muted p-4 text-sm leading-6">
              <code>{code}</code>
            </pre>
          );
        }

        if (lines.length >= 2 && lines[0].includes('|') && /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(lines[1])) {
          const rows = lines.map((line) =>
            line
              .replace(/^\||\|$/g, '')
              .split('|')
              .map((cell) => cell.trim())
          );
          const [head, , ...body] = rows;
          return (
            <div key={index} className="overflow-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr>
                    {head.map((cell, cellIndex) => (
                      <th key={cellIndex} className="border bg-muted px-3 py-2 text-left font-medium">
                        {inlineMarkdown(cell)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {body.map((row, rowIndex) => (
                    <tr key={rowIndex}>
                      {row.map((cell, cellIndex) => (
                        <td key={cellIndex} className="border px-3 py-2">
                          {inlineMarkdown(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        if (/^-{3,}$/.test(trimmed)) {
          return <hr key={index} className="border-border" />;
        }

        const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);
        if (heading) {
          const level = heading[1].length;
          const className = level <= 1 ? 'text-3xl font-bold' : level === 2 ? 'text-2xl font-semibold' : 'text-xl font-semibold';
          const children = inlineMarkdown(heading[2]);
          if (level === 1) return <h1 key={index} className={className}>{children}</h1>;
          if (level === 2) return <h2 key={index} className={className}>{children}</h2>;
          return <h3 key={index} className={className}>{children}</h3>;
        }

        if (lines.every((line) => /^[-*]\s+\[[ xX]]\s+/.test(line.trim()))) {
          return (
            <ul key={index} className="space-y-1 pl-1">
              {lines.map((line, lineIndex) => {
                const checked = /^[-*]\s+\[[xX]]\s+/.test(line.trim());
                return (
                  <li key={lineIndex} className="flex items-start gap-2">
                    <input type="checkbox" checked={checked} readOnly className="mt-2" />
                    <span>{inlineMarkdown(line.trim().replace(/^[-*]\s+\[[ xX]]\s+/, ''))}</span>
                  </li>
                );
              })}
            </ul>
          );
        }

        if (lines.every((line) => /^[-*]\s+/.test(line.trim()))) {
          return (
            <ul key={index} className="list-disc space-y-1 pl-6">
              {lines.map((line, lineIndex) => (
                <li key={lineIndex}>{inlineMarkdown(line.trim().replace(/^[-*]\s+/, ''))}</li>
              ))}
            </ul>
          );
        }

        if (lines.every((line) => /^\d+\.\s+/.test(line.trim()))) {
          return (
            <ol key={index} className="list-decimal space-y-1 pl-6">
              {lines.map((line, lineIndex) => (
                <li key={lineIndex}>{inlineMarkdown(line.trim().replace(/^\d+\.\s+/, ''))}</li>
              ))}
            </ol>
          );
        }

        if (lines.every((line) => /^>\s?/.test(line.trim()))) {
          return (
            <blockquote key={index} className="border-l-4 pl-4 text-muted-foreground">
              {inlineMarkdown(lines.map((line) => line.trim().replace(/^>\s?/, '')).join('\n'))}
            </blockquote>
          );
        }

        return (
          <p key={index} className="whitespace-pre-wrap">
            {inlineMarkdown(trimmed)}
          </p>
        );
      })}
    </div>
  );
}
