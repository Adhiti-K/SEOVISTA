import React, { useState, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles,
  Send,
  Trash2,
  X,
  Copy,
  Check,
  Maximize2,
  Globe,
  ArrowUpRight
} from 'lucide-react';
import api, { call } from '../services/api.js';
import MarkdownRenderer from './MarkdownRenderer.jsx';

const SUGGESTED_PROMPTS = [
  {
    title: 'Improve SEO Score',
    desc: 'Actionable steps to lift your technical and on-page score.',
    query: 'How can I improve my SEO score?'
  },
  {
    title: 'Explain SEO Issues',
    desc: 'Break down critical and high issues detected in my audit.',
    query: 'Explain my SEO issues and tell me which ones to fix first.'
  },
  {
    title: 'Meta Description Ideas',
    desc: 'Draft compelling click-worthy descriptions based on my site.',
    query: 'Generate an SEO-friendly meta description for my website.'
  },
  {
    title: 'Better Page Titles',
    desc: 'Optimize title tag length, clarity, and keyword focus.',
    query: 'Suggest better page titles based on my current website content.'
  },
  {
    title: 'Competitor Strengths',
    desc: 'Inspect what tracked rivals do well in their technical SEO.',
    query: "Analyze my competitor's strengths compared to my website."
  }
];

export function ChatWorkspace({
  websites = [],
  activeWebsiteId,
  variant = 'widget', // 'widget' | 'page'
  onClose,
  onNavigate
}) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedSiteId, setSelectedSiteId] = useState(activeWebsiteId || '');
  const [copiedIdx, setCopiedIdx] = useState(null);
  const messagesEndRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (activeWebsiteId && !selectedSiteId) setSelectedSiteId(activeWebsiteId);
    else if (!selectedSiteId && websites.length > 0) setSelectedSiteId(websites[0].id);
  }, [activeWebsiteId, websites]);

  useEffect(() => {
    if (messages.length > 0 || loading) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [messages, loading]);

  const copyText = (text, idx) => {
    navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    toast.success('Response copied to clipboard');
    setTimeout(() => setCopiedIdx(null), 1800);
  };

  const handleSend = async (customMsg) => {
    const textToSend = (customMsg ?? input).trim();
    if (!textToSend || loading) return;

    const userMsg = {
      sender: 'user',
      text: textToSend,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!customMsg) setInput('');
    setLoading(true);

    try {
      const res = await call(
        api.post('/chat', {
          message: textToSend,
          website_id: selectedSiteId ? Number(selectedSiteId) : undefined,
          history: messages.slice(-6)
        })
      );

      setMessages((prev) => [
        ...prev,
        {
          sender: 'bot',
          text: res.reply,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    } catch (err) {
      toast.error(err.message || 'Failed to reach AI Assistant');
      setMessages((prev) => [
        ...prev,
        {
          sender: 'bot',
          text: 'I could not reach the Gemini AI service right now. Please check your connection or verify `GEMINI_API_KEY` in the server `.env`.',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const clearChat = () => {
    setMessages([]);
    toast.success('Conversation cleared');
  };

  const jumpTo = (path) => {
    if (onNavigate) onNavigate(path);
    else navigate(path);
  };

  const currentSite = websites.find((w) => String(w.id) === String(selectedSiteId));
  const isPage = variant === 'page';

  return (
    <div className={isPage ? 'chat-page-container' : 'chat-window'}>
      {/* Header */}
      <div className="chat-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div className="chat-avatar">
            <Sparkles size={17} />
          </div>
          <div>
            <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#fff', letterSpacing: '-0.01em' }}>
              SEOVISTA AI Assistant
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 1 }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#22C55E' }} />
              <span style={{ color: '#CBD5E1', fontSize: '0.73rem' }}>
                {currentSite ? `Grounded in ${currentSite.name}` : 'General SEO Advisor'}
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {messages.length > 0 && (
            <button
              type="button"
              className="chat-tool-btn"
              onClick={clearChat}
              title="Clear conversation"
            >
              <Trash2 size={13} />
              <span>Clear</span>
            </button>
          )}
          {!isPage && (
            <button
              type="button"
              className="chat-tool-btn"
              onClick={() => {
                onClose?.();
                navigate('/assistant');
              }}
              title="Open full workspace"
            >
              <Maximize2 size={13} />
            </button>
          )}
          {!isPage && onClose && (
            <button type="button" className="chat-close-btn" onClick={onClose} title="Close">
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Website Context Selector */}
      <div className="chat-context-bar">
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
          <Globe size={14} color="var(--primary)" />
          Website Context
        </span>
        <select
          value={selectedSiteId}
          onChange={(e) => setSelectedSiteId(e.target.value)}
          className="chat-site-select"
        >
          <option value="">General SEO (All Sites)</option>
          {websites.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name} ({w.url})
            </option>
          ))}
        </select>
      </div>

      {/* Messages / Welcome View */}
      <div className="chat-messages-container">
        {messages.length === 0 ? (
          <div className="chat-welcome-screen">
            <div className="chat-welcome-icon">
              <Sparkles size={22} />
            </div>
            <h3 style={{ fontSize: isPage ? '1.25rem' : '1.05rem', marginBottom: 4 }}>
              Ask your AI SEO Strategist
            </h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', lineHeight: 1.5 }}>
              Powered by Google Gemini and grounded in your real audit scores, detected issues, keywords, and tracked competitors.
            </p>

            <div className="chat-starter-grid">
              {SUGGESTED_PROMPTS.slice(0, isPage ? 5 : 4).map((sc, idx) => (
                <div
                  key={idx}
                  className="chat-starter-card"
                  onClick={() => handleSend(sc.query)}
                >
                  <b>{sc.title}</b>
                  <small>{sc.desc}</small>
                </div>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m, i) => (
            <div
              key={i}
              className={`chat-bubble-row ${m.sender === 'user' ? 'user-row' : 'bot-row'}`}
            >
              {m.sender === 'bot' && (
                <div className="chat-bot-icon">
                  <Sparkles size={14} />
                </div>
              )}
              <div className={`chat-bubble ${m.sender}`}>
                <div className="chat-text">
                  {m.sender === 'bot' ? <MarkdownRenderer content={m.text} /> : <span>{m.text}</span>}
                </div>
                <div className="chat-meta">
                  <span>{m.time}</span>
                  {m.sender === 'bot' && (
                    <button
                      type="button"
                      className="chat-copy-mini-btn"
                      onClick={() => copyText(m.text, i)}
                    >
                      {copiedIdx === i ? <Check size={12} /> : <Copy size={12} />}
                      <span>{copiedIdx === i ? 'Copied' : 'Copy'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}

        {loading && (
          <div className="chat-bubble-row bot-row">
            <div className="chat-bot-icon">
              <Sparkles size={14} />
            </div>
            <div className="chat-bubble bot chat-typing-bubble">
              <span className="chat-dot" />
              <span className="chat-dot" />
              <span className="chat-dot" />
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Quick Navigation Chips */}
      <div className="chat-quick-nav">
        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>Jump to:</span>
        {[
          ['SEO Audit', '/audit'],
          ['Competitors', '/competitors'],
          ['Issues', '/issues'],
          ['Reports', '/reports']
        ].map(([label, path]) => (
          <button key={path} type="button" className="chat-nav-chip" onClick={() => jumpTo(path)}>
            {label}
            <ArrowUpRight size={11} />
          </button>
        ))}
      </div>

      {/* Input Footer */}
      <form
        className="chat-input-form"
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
      >
        <input
          type="text"
          placeholder={
            currentSite ? `Ask about ${currentSite.name}'s SEO performance…` : 'Ask any SEO question…'
          }
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={loading}
          className="chat-input-field"
        />
        <button type="submit" disabled={loading || !input.trim()}>
          <Send size={15} />
          <span>Send</span>
        </button>
      </form>
    </div>
  );
}

export default function ChatWidget({ activeWebsiteId, websites = [] }) {
  const [isOpen, setIsOpen] = useState(false);
  const navigate = useNavigate();

  return (
    <div className="chat-widget-root">
      {!isOpen && (
        <button
          type="button"
          className="chat-floating-btn"
          onClick={() => setIsOpen(true)}
          title="Open SEOVISTA AI Assistant"
          aria-label="Open AI SEO Assistant"
        >
          <Sparkles size={16} />
          <span>AI SEO Assistant</span>
          <span className="chat-badge-pulse" />
        </button>
      )}

      {isOpen && (
        <ChatWorkspace
          websites={websites}
          activeWebsiteId={activeWebsiteId}
          variant="widget"
          onClose={() => setIsOpen(false)}
          onNavigate={(path) => {
            setIsOpen(false);
            navigate(path);
          }}
        />
      )}
    </div>
  );
}
