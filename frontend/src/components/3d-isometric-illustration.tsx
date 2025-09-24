import React from 'react';
import { Bot, Code, Shield, Search, MessageSquare } from 'lucide-react';

export const IsometricIllustration = () => {
  return (
    <div className="flex items-center justify-center min-h-[600px] p-8">
      <div className="relative w-full max-w-md">
        {/* Intelligent Code Review Block */}
        <div className="absolute top-0 left-8 transform -rotate-12 animate-float">
          <div className="w-32 h-32 bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl shadow-elevation flex items-center justify-center">
            <div className="text-center text-white">
              <Code className="w-8 h-8 mx-auto mb-2" />
              <div className="text-xs font-semibold">Intelligent Review</div>
            </div>
          </div>
          {/* Connecting line */}
          <div className="absolute top-16 left-32 w-16 h-0.5 bg-blue-300 transform rotate-45"></div>
        </div>

        {/* AI Code Fixes Block */}
        <div className="absolute top-12 right-8 transform rotate-12 animate-float-delayed">
          <div className="w-32 h-32 bg-gradient-to-br from-green-500 to-green-600 rounded-xl shadow-elevation flex items-center justify-center">
            <div className="text-center text-white">
              <Shield className="w-8 h-8 mx-auto mb-2" />
              <div className="text-xs font-semibold">AI Code Fixes</div>
            </div>
          </div>
          {/* Connecting line */}
          <div className="absolute top-16 right-32 w-16 h-0.5 bg-green-300 transform -rotate-45"></div>
        </div>

        {/* Feed Learning Block */}
        <div className="absolute top-48 left-0 transform -rotate-6 animate-float-delayed-2">
          <div className="w-32 h-32 bg-gradient-to-br from-purple-500 to-purple-600 rounded-xl shadow-elevation flex items-center justify-center">
            <div className="text-center text-white">
              <Search className="w-8 h-8 mx-auto mb-2" />
              <div className="text-xs font-semibold">Feed Learning</div>
            </div>
          </div>
          {/* Connecting line */}
          <div className="absolute top-16 left-32 w-20 h-0.5 bg-purple-300 transform rotate-30"></div>
        </div>

        {/* Central Chatbot Platform */}
        <div className="absolute top-32 left-1/2 transform -translate-x-1/2 z-10">
          <div className="w-40 h-40 bg-gradient-to-br from-blue-600 to-indigo-700 rounded-2xl shadow-elevation flex items-center justify-center relative">
            <div className="text-center text-white">
              <div className="relative">
                <Bot className="w-12 h-12 mx-auto mb-2" />
                <MessageSquare className="w-6 h-6 absolute -top-1 -right-1 bg-white text-blue-600 rounded-full p-1" />
              </div>
              <div className="text-sm font-bold">CodeCritic</div>
              <div className="text-xs">AI Platform</div>
            </div>
          </div>
        </div>

        {/* Floating elements */}
        <div className="absolute top-8 left-1/2 w-4 h-4 bg-blue-400 rounded-full animate-float opacity-60"></div>
        <div className="absolute bottom-8 right-4 w-6 h-6 bg-purple-400 rounded-full animate-float-delayed opacity-40"></div>
        <div className="absolute bottom-16 left-4 w-3 h-3 bg-green-400 rounded-full animate-float-delayed-2 opacity-50"></div>
      </div>
    </div>
  );
};