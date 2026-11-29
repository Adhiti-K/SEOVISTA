import React, { useState, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import api, { call } from '../services/api.js';
import MarkdownRenderer from './MarkdownRenderer.jsx';

export default function ChatWidget({ activeWebsiteId, websites = [] }) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedSiteId, setSelectedSiteId] = useState(activeWebsiteId || '');
  const messagesEndRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (activeWebsiteId) setSelectedSiteId(activeWebsiteId);
    else if (!selectedSiteId && websites.length > 0) setSelectedSiteId(websites[0].id);
  }, [activeWebsiteId, websites]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, loading]);

  const copyText = (t) => {
    navigator.clipboard.writeText(t);
    toast.success('Response copied to clipboard!');
  };

  const handleSend = async (customMsg) => {
    const textToSend = customMsg || input.trim();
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

      const botMsg = {
        sender: 'bot',
        text: res.reply,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      toast.error(err.message || 'Failed to reach AI Assistant');
      setMessages((prev) => [
        ...prev,
        {
          sender: 'bot',
          text: '⚠️ I encountered an issue connecting to the AI service. Please verify your internet connection or check your GEMINI_API_KEY.',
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

  const starterCards = [
    {
      title: 'Prioritize Issues',
      desc: 'Which problems should I fix first to raise my score?',
      query: 'What are my top critical and high severity issues, and which should I fix first?'
    },
    {
      title: 'Title & Meta Description',
      desc: 'How do I optimize my titles and meta tags?',
      query: 'How can I improve my page title and meta description according to Google best practices?'
    },
    {
      title: 'Analyze Competitors',
      desc: 'Compare my site against my competitors.',
      query: 'What do my tracked competitors do better in their on-page SEO?'
    },
    {
      title: 'Content & Headings',
      desc: 'How should I structure my H1 and H2 tags?',
      query: 'How do I optimize my H1 headings and avoid thin content penalties?'
    }
  ];

  const currentSite = websites.find(w => String(w.id) === String(selectedSiteId));

  return (
    <div className="chat-widget-root">
      {/* Floating Toggle Button */}
      {!isOpen && (
        <button
          className="chat-floating-btn"
          onClick={() => setIsOpen(true)}
          title="Open SEO AI Assistant"
          aria-label="Open AI SEO Chatbot"
        >
          <span style={{ fontSize: '1.25rem', marginRight: 6 }}>✨</span>
          <span>SEO Assistant</span>
          <span className="chat-badge-pulse" />
        </button>
      )}

      {/* Expandable Chat Window */}
      {isOpen && (
        <div className="chat-window">
          {/* Header */}
          <div className="chat-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="chat-avatar">✨</div>
              <div>
                <b style={{ display: 'block', fontSize: '0.95rem', color: '#fff', letterSpacing: '-0.2px' }}>
                  SEO-Vist AI Assistant
                </b>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981' }} />
                  <small style={{ color: '#cbd5e1', fontSize: '0.73rem' }}>
                    {currentSite ? `Context: ${currentSite.name}` : 'General SEO Advisor'}
                  </small>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {messages.length > 0 && (
                <button
                  className="chat-tool-btn"
                  onClick={clearChat}
                  title="Clear conversation"
                >
                  Clear
                </button>
              )}
              <button
                className="chat-close-btn"
                onClick={() => setIsOpen(false)}
                title="Close chat"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Context Selector Bar */}
          <div className="chat-context-bar">
            <span><b>Audited Site:</b></span>
            <select
              value={selectedSiteId}
              onChange={(e) => setSelectedSiteId(e.target.value)}
              className="chat-site-select"
            >
              <option value="">General (No Website Context)</option>
              {websites.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.url})
                </option>
              ))}
            </select>
          </div>

          {/* Messages & Welcome View */}
          <div className="chat-messages-container">
            {messages.length === 0 ? (
              <div className="chat-welcome-screen">
                <div className="chat-welcome-icon">⚡</div>
                <h3 style={{ margin: '8px 0 4px', color: '#1e1b4b', fontSize: '1.1rem' }}>
                  Welcome to your SEO Co-Pilot
                </h3>
                <p style={{ color: '#64748b', fontSize: '0.85rem', margin: '0 0 16px', lineHeight: 1.4 }}>
                  Ask questions about your site's technical health, keyword strategies, or choose a starter topic below:
                </p>

                <div className="chat-starter-grid">
                  {starterCards.map((sc, idx) => (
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
                  {m.sender === 'bot' && <div className="chat-bot-icon">✨</div>}
                  <div className={`chat-bubble ${m.sender}`}>
                    <div className="chat-text">
                      {m.sender === 'bot' ? (
                        <MarkdownRenderer content={m.text} />
                      ) : (
                        <span>{m.text}</span>
                      )}
                    </div>
                    <div className="chat-meta">
                      <span className="chat-time">{m.time}</span>
                      {m.sender === 'bot' && (
                        <button
                          className="chat-copy-mini-btn"
                          onClick={() => copyText(m.text)}
                          title="Copy response"
                        >
                          Copy
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}

            {loading && (
              <div className="chat-bubble-row bot-row">
                <div className="chat-bot-icon">✨</div>
                <div className="chat-bubble bot chat-typing-bubble">
                  <span className="chat-dot" />
                  <span className="chat-dot" />
                  <span className="chat-dot" />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Navigation Shortcuts */}
          <div className="chat-quick-nav">
            <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>Quick Jump:</span>
            <button className="chat-nav-chip" onClick={() => { setIsOpen(false); navigate('/audit'); }}>SEO Audit</button>
            <button className="chat-nav-chip" onClick={() => { setIsOpen(false); navigate('/competitors'); }}>Competitors</button>
            <button className="chat-nav-chip" onClick={() => { setIsOpen(false); navigate('/issues'); }}>Issues</button>
            <button className="chat-nav-chip" onClick={() => { setIsOpen(false); navigate('/reports'); }}>Reports</button>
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
              placeholder={currentSite ? `Ask about ${currentSite.name}'s SEO…` : 'Ask any SEO question…'}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={loading}
              className="chat-input-field"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="chat-send-btn"
            >
              Send
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
