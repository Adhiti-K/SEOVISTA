import React from 'react';

/**
 * Lightweight, robust Markdown renderer for Chatbot responses.
 * Formats:
 * - Headings (###, ##, #)
 * - Bold text (**text**)
 * - Code blocks (```code```) & inline code (`code`)
 * - Bullet lists (* or -)
 * - Numbered lists (1. 2.)
 * - Horizontal rules (---)
 */
export default function MarkdownRenderer({ content }) {
  if (!content) return null;

  // Split into lines to parse line-by-line blocks
  const lines = content.split('\n');
  const elements = [];
  let currentList = null;
  let codeBlock = null;

  const renderInline = (str) => {
    if (!str) return '';
    // Format bold and inline code
    const parts = [];
    let remaining = str;
    let keyIdx = 0;

    // Replace bold **text**
    const regex = /(\*\*.*?\*\*|`.*?`)/g;
    let match;
    let lastIndex = 0;

    while ((match = regex.exec(str)) !== null) {
      if (match.index > lastIndex) {
        parts.push(str.substring(lastIndex, match.index));
      }
      const token = match[0];
      if (token.startsWith('**') && token.endsWith('**')) {
        parts.push(
          <strong key={keyIdx++} style={{ fontWeight: 700, color: 'inherit' }}>
            {token.slice(2, -2)}
          </strong>
        );
      } else if (token.startsWith('`') && token.endsWith('`')) {
        parts.push(
          <code
            key={keyIdx++}
            style={{
              background: '#f1f5f9',
              color: '#4338ca',
              padding: '2px 5px',
              borderRadius: 4,
              fontSize: '0.85em',
              fontFamily: 'monospace'
            }}
          >
            {token.slice(1, -1)}
          </code>
        );
      }
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < str.length) {
      parts.push(str.substring(lastIndex));
    }

    return parts.length ? parts : str;
  };

  lines.forEach((line, index) => {
    const trimmed = line.trim();

    // Code block toggle
    if (trimmed.startsWith('```')) {
      if (codeBlock !== null) {
        elements.push(
          <pre
            key={`code-${index}`}
            style={{
              background: '#0f172a',
              color: '#e2e8f0',
              padding: '10px 14px',
              borderRadius: 6,
              fontSize: '0.82rem',
              overflowX: 'auto',
              margin: '8px 0'
            }}
          >
            <code>{codeBlock.join('\n')}</code>
          </pre>
        );
        codeBlock = null;
      } else {
        if (currentList) {
          elements.push(currentList);
          currentList = null;
        }
        codeBlock = [];
      }
      return;
    }

    if (codeBlock !== null) {
      codeBlock.push(line);
      return;
    }

    // Horizontal rule
    if (trimmed === '---' || trimmed === '***') {
      if (currentList) {
        elements.push(currentList);
        currentList = null;
      }
      elements.push(<hr key={`hr-${index}`} style={{ border: 'none', borderTop: '1px solid #e2e8f0', margin: '10px 0' }} />);
      return;
    }

    // Headings
    if (trimmed.startsWith('### ')) {
      if (currentList) {
        elements.push(currentList);
        currentList = null;
      }
      elements.push(
        <h4 key={`h3-${index}`} style={{ margin: '12px 0 6px', fontSize: '0.98rem', fontWeight: 700, color: '#1e1b4b' }}>
          {renderInline(trimmed.slice(4))}
        </h4>
      );
      return;
    }
    if (trimmed.startsWith('## ')) {
      if (currentList) {
        elements.push(currentList);
        currentList = null;
      }
      elements.push(
        <h3 key={`h2-${index}`} style={{ margin: '14px 0 6px', fontSize: '1.05rem', fontWeight: 700, color: '#1e1b4b' }}>
          {renderInline(trimmed.slice(3))}
        </h3>
      );
      return;
    }
    if (trimmed.startsWith('# ')) {
      if (currentList) {
        elements.push(currentList);
        currentList = null;
      }
      elements.push(
        <h2 key={`h1-${index}`} style={{ margin: '16px 0 8px', fontSize: '1.15rem', fontWeight: 800, color: '#1e1b4b' }}>
          {renderInline(trimmed.slice(2))}
        </h2>
      );
      return;
    }

    // Bullet lists
    if (trimmed.startsWith('* ') || trimmed.startsWith('- ')) {
      const itemText = trimmed.slice(2);
      if (!currentList || currentList.type !== 'ul') {
        if (currentList) elements.push(currentList);
        currentList = {
          type: 'ul',
          items: [itemText],
          key: `ul-${index}`
        };
      } else {
        currentList.items.push(itemText);
      }
      return;
    }

    // Numbered lists
    const numMatch = trimmed.match(/^(\d+)\.\s+(.*)/);
    if (numMatch) {
      const itemText = numMatch[2];
      if (!currentList || currentList.type !== 'ol') {
        if (currentList) elements.push(currentList);
        currentList = {
          type: 'ol',
          items: [itemText],
          key: `ol-${index}`
        };
      } else {
        currentList.items.push(itemText);
      }
      return;
    }

    // Empty line resets lists
    if (!trimmed) {
      if (currentList) {
        elements.push(
          currentList.type === 'ul' ? (
            <ul key={currentList.key} style={{ margin: '6px 0 8px', paddingLeft: 20 }}>
              {currentList.items.map((it, i) => (
                <li key={i} style={{ marginBottom: 4, lineHeight: 1.45 }}>{renderInline(it)}</li>
              ))}
            </ul>
          ) : (
            <ol key={currentList.key} style={{ margin: '6px 0 8px', paddingLeft: 20 }}>
              {currentList.items.map((it, i) => (
                <li key={i} style={{ marginBottom: 4, lineHeight: 1.45 }}>{renderInline(it)}</li>
              ))}
            </ol>
          )
        );
        currentList = null;
      }
      return;
    }

    // Standard paragraph
    if (currentList) {
      elements.push(
        currentList.type === 'ul' ? (
          <ul key={currentList.key} style={{ margin: '6px 0 8px', paddingLeft: 20 }}>
            {currentList.items.map((it, i) => (
              <li key={i} style={{ marginBottom: 4, lineHeight: 1.45 }}>{renderInline(it)}</li>
            ))}
          </ul>
        ) : (
          <ol key={currentList.key} style={{ margin: '6px 0 8px', paddingLeft: 20 }}>
            {currentList.items.map((it, i) => (
              <li key={i} style={{ marginBottom: 4, lineHeight: 1.45 }}>{renderInline(it)}</li>
            ))}
          </ol>
        )
      );
      currentList = null;
    }

    elements.push(
      <p key={`p-${index}`} style={{ margin: '4px 0 6px', lineHeight: 1.5 }}>
        {renderInline(line)}
      </p>
    );
  });

  if (currentList) {
    elements.push(
      currentList.type === 'ul' ? (
        <ul key={currentList.key} style={{ margin: '6px 0 8px', paddingLeft: 20 }}>
          {currentList.items.map((it, i) => (
            <li key={i} style={{ marginBottom: 4, lineHeight: 1.45 }}>{renderInline(it)}</li>
          ))}
        </ul>
      ) : (
        <ol key={currentList.key} style={{ margin: '6px 0 8px', paddingLeft: 20 }}>
          {currentList.items.map((it, i) => (
            <li key={i} style={{ marginBottom: 4, lineHeight: 1.45 }}>{renderInline(it)}</li>
          ))}
        </ol>
      )
    );
  }

  return <div className="markdown-body">{elements}</div>;
}
