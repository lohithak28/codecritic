import React from 'react';

// Simple 3D Chatbot SVG illustration (distinct from Index)
export const Chatbot3DIllustration = () => (
  <svg width="320" height="260" viewBox="0 0 320 260" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="bg" cx="50%" cy="50%" r="80%" fx="50%" fy="50%" gradientTransform="rotate(45)">
        <stop offset="0%" stopColor="#e0e7ff"/>
        <stop offset="60%" stopColor="#f3e8ff"/>
        <stop offset="100%" stopColor="#ffe4fa"/>
      </radialGradient>
      <linearGradient id="botBody" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#7c3aed"/>
        <stop offset="100%" stopColor="#a5b4fc"/>
      </linearGradient>
      <linearGradient id="botFace" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#fff"/>
        <stop offset="100%" stopColor="#f3e8ff"/>
      </linearGradient>
    </defs>
    <ellipse cx="160" cy="210" rx="120" ry="30" fill="url(#bg)" opacity="0.5"/>
    <g>
      <ellipse cx="160" cy="120" rx="70" ry="60" fill="url(#botBody)" stroke="#6366f1" strokeWidth="3"/>
      <ellipse cx="160" cy="110" rx="50" ry="40" fill="url(#botFace)" stroke="#6366f1" strokeWidth="2"/>
      <ellipse cx="140" cy="110" rx="7" ry="10" fill="#6366f1"/>
      <ellipse cx="180" cy="110" rx="7" ry="10" fill="#6366f1"/>
      <rect x="145" y="130" width="30" height="8" rx="4" fill="#6366f1" opacity="0.2"/>
      <ellipse cx="120" cy="160" rx="10" ry="18" fill="#a5b4fc" stroke="#6366f1" strokeWidth="2"/>
      <ellipse cx="200" cy="160" rx="10" ry="18" fill="#a5b4fc" stroke="#6366f1" strokeWidth="2"/>
      <rect x="110" y="180" width="100" height="20" rx="10" fill="#6366f1" opacity="0.1"/>
      <rect x="150" y="60" width="20" height="20" rx="10" fill="#6366f1" opacity="0.7"/>
      <ellipse cx="160" cy="60" rx="8" ry="4" fill="#fff" opacity="0.7"/>
    </g>
    <g>
      <rect x="220" y="80" width="40" height="20" rx="10" fill="#f472b6" opacity="0.7"/>
      <rect x="60" y="80" width="40" height="20" rx="10" fill="#38bdf8" opacity="0.7"/>
      <rect x="250" y="100" width="10" height="30" rx="5" fill="#f472b6" opacity="0.5"/>
      <rect x="60" y="100" width="10" height="30" rx="5" fill="#38bdf8" opacity="0.5"/>
    </g>
    <text x="160" y="240" textAnchor="middle" fill="#6366f1" fontSize="18" fontWeight="bold">Chatbot</text>
  </svg>
);

export default Chatbot3DIllustration;
