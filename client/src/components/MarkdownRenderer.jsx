import React from 'react';

/**
 * Lightweight, robust Markdown renderer for Chatbot responses.
 * Uses CSS design tokens for dark-first and light-theme compatibility.
 */
export default function MarkdownRenderer({ content }) {
  if (!content) return null;

  const lines = content.split('\n');
  const elements = [];
  let currentList = null;
  let codeBlock = null;

  const renderInline = (str) => {
    if (!str) return '';
    const parts = [];
    let keyIdx = 0;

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
          <strong key={keyIdx++} style={{ fontWeight: 700, color: 'var(--text-strong)' }}>
            {token.slice(2, -2)}
          </strong>
        );
      } else if (token.startsWith('`') && token.endsWith('`')) {
        parts.push(
          <code
            key={keyIdx++}
            style={{
              background: 'var(--surface-2)',
              color: 'var(--cyan)',
              border: '1px solid var(--border)',
              padding: '1px 5px',
              borderRadius: 4,
              fontSize: '0.84em',
              fontFamily: 'var(--font-mono)'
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

  const flushList = () => {
    if (!currentList) return;
    const Tag = currentList.type === 'ul' ? 'ul' : 'ol';
    elements.push(
      <Tag key={currentList.key} style={{ margin: '6px 0 8px', paddingLeft: 20 }}>
        {currentList.items.map((it, i) => (
          <li key={i} style={{ marginBottom: 4, lineHeight: 1.5 }}>
            {renderInline(it)}
          </li>
        ))}
      </Tag>
    );
    currentList = null;
  };

  lines.forEach((line, index) => {
    const trimmed = line.trim();

    if (trimmed.startsWith('```')) {
      if (codeBlock !== null) {
        elements.push(
          <pre
            key={`code-${index}`}
            style={{
              background: '#080E1A',
              color: '#E2E8F0',
              border: '1px solid var(--border)',
              padding: '10px 14px',
              borderRadius: 8,
              fontSize: '0.81rem',
              overflowX: 'auto',
              margin: '8px 0'
            }}
          >
            <code>{codeBlock.join('\n')}</code>
          </pre>
        );
        codeBlock = null;
      } else {
        flushList();
        codeBlock = [];
      }
      return;
    }

    if (codeBlock !== null) {
      codeBlock.push(line);
      return;
    }

    if (trimmed === '---' || trimmed === '***') {
      flushList();
      elements.push(<hr key={`hr-${index}`} style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '10px 0' }} />);
      return;
    }

    if (trimmed.startsWith('### ')) {
      flushList();
      elements.push(
        <h4 key={`h3-${index}`} style={{ margin: '12px 0 6px', fontSize: '0.96rem', fontWeight: 700, color: 'var(--text-strong)' }}>
          {renderInline(trimmed.slice(4))}
        </h4>
      );
      return;
    }
    if (trimmed.startsWith('## ')) {
      flushList();
      elements.push(
        <h3 key={`h2-${index}`} style={{ margin: '14px 0 6px', fontSize: '1.03rem', fontWeight: 700, color: 'var(--text-strong)' }}>
          {renderInline(trimmed.slice(3))}
        </h3>
      );
      return;
    }
    if (trimmed.startsWith('# ')) {
      flushList();
      elements.push(
        <h2 key={`h1-${index}`} style={{ margin: '16px 0 8px', fontSize: '1.12rem', fontWeight: 800, color: 'var(--text-strong)' }}>
          {renderInline(trimmed.slice(2))}
        </h2>
      );
      return;
    }

    if (trimmed.startsWith('* ') || trimmed.startsWith('- ')) {
      const itemText = trimmed.slice(2);
      if (!currentList || currentList.type !== 'ul') {
        flushList();
        currentList = { type: 'ul', items: [itemText], key: `ul-${index}` };
      } else {
        currentList.items.push(itemText);
      }
      return;
    }

    const numMatch = trimmed.match(/^(\d+)\.\s+(.*)/);
    if (numMatch) {
      const itemText = numMatch[2];
      if (!currentList || currentList.type !== 'ol') {
        flushList();
        currentList = { type: 'ol', items: [itemText], key: `ol-${index}` };
      } else {
        currentList.items.push(itemText);
      }
      return;
    }

    if (!trimmed) {
      flushList();
      return;
    }

    flushList();
    elements.push(
      <p key={`p-${index}`} style={{ margin: '4px 0 6px', lineHeight: 1.55 }}>
        {renderInline(line)}
      </p>
    );
  });

  flushList();

  return <div className="markdown-body">{elements}</div>;
}
