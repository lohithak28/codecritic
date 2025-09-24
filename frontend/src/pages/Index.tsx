import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { IsometricIllustration } from '@/components/3d-isometric-illustration';
import { FeatureCards } from '@/components/feature-cards';
import { EnterpriseLogos } from '@/components/enterprise-logos';

const Index = () => {
  return (
  <div className="min-h-screen bg-gradient-to-br from-blue-100 via-violet-100 to-pink-100">
      <div className="grid lg:grid-cols-2 min-h-screen">
        {/* Left side - 3D Illustration */}
        <div className="hidden lg:flex flex-col justify-center bg-gradient-hero">
          <div className="flex-1 flex items-center justify-center">
            <IsometricIllustration />
          </div>
        </div>

        {/* Right side - Main Content */}
        <div className="flex flex-col justify-center p-8 lg:p-12">
          <div className="max-w-2xl mx-auto">
            {/* Header */}
            <div className="text-center mb-12">
              <div className="flex items-center justify-center space-x-3 mb-6">
                <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center">
                  <span className="text-primary-foreground font-bold text-lg">CC</span>
                </div>
                <h1 className="text-4xl font-bold text-foreground">CodeCritic</h1>
              </div>
              <p className="text-xl text-muted-foreground mb-2">
                AI-Powered Code Review Platform
              </p>
              <p className="text-sm text-muted-foreground">
                Intelligent code analysis • Team collaboration • Performance insights
              </p>
            </div>

            {/* Feature Cards */}
            <FeatureCards />

            {/* CTA Button */}
            <div className="text-center">
              <Link to="/login">
                <Button size="lg" className="px-8 py-3 text-lg">
                  Get Started
                </Button>
              </Link>
              
            </div>
          </div>
        </div>
      </div>

      {/* ...existing code... (logos section removed for mobile) */}
    </div>
  );
};

export default Index;
