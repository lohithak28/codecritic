import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Brain, Wrench, TrendingUp } from 'lucide-react';

export const FeatureCards = () => {
  const features = [
    {
      title: 'Intelligent Code Review',
      description: 'AI-powered code analysis that understands context and provides meaningful insights.',
      icon: Brain,
      gradient: 'from-blue-500 to-purple-600'
    },
    {
      title: 'AI Suggested Code Fixes',
      description: 'Get automated suggestions for code improvements and bug fixes.',
      icon: Wrench,
      gradient: 'from-purple-500 to-pink-600'
    },
    {
      title: 'Feed Backend Driven Learning',
      description: 'Continuous learning system that adapts to your coding patterns and team standards.',
      icon: TrendingUp,
      gradient: 'from-pink-500 to-red-600'
    }
  ];

  return (
  <div className="grid md:grid-cols-3 gap-6 mb-12">
      {features.map((feature, index) => {
        const Icon = feature.icon;
        return (
          <Card 
            key={feature.title}
            className="group hover:shadow-elevation transition-all duration-300 hover:-translate-y-2 cursor-pointer border-border/50 hover:border-primary/50"
          >
            <CardContent className="p-6 text-center">
              <div className={`w-16 h-16 mx-auto mb-4 rounded-full bg-gradient-to-br ${feature.gradient} flex items-center justify-center group-hover:scale-110 transition-transform duration-300`}>
                <Icon className="w-8 h-8 text-white" />
              </div>
              <h3 className="text-lg font-semibold text-card-foreground mb-2 group-hover:text-primary transition-colors">
                {feature.title}
              </h3>
              <p className="text-muted-foreground text-sm leading-relaxed">
                {feature.description}
              </p>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
};