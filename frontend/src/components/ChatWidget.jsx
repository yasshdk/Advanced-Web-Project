import React, { useState } from "react";
import "./ChatWidget.css";

export default function ChatWidget() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="chat-widget">
      {!isOpen && (
        <button
          className="chat-toggle"
          onClick={() => setIsOpen(true)}
          aria-label="Open chat"
        >
          <span>Need Help? ✨</span>
        </button>
      )}

      {isOpen && (
        <div className="chat-window">
          <div className="chat-header">
            <div>
              <strong>Customer Support</strong>
              <small>We're here to help!</small>
            </div>

            <button
              className="chat-close"
              onClick={() => setIsOpen(false)}
              aria-label="Close chat"
            >
              ×
            </button>
          </div>

          <div className="chat-messages">
            <div className="chat-message">
              Hello! 👋 How can we help you today?
            </div>
          </div>

          <form
            className="chat-input-area"
            onSubmit={(e) => {
              e.preventDefault();
              // Add your message sending logic here
            }}
          >
            <input type="text" placeholder="Type your message..." />
            <button type="submit">➤</button>
          </form>
        </div>
      )}
    </div>
  );
}
