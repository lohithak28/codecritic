import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Github, GitBranch } from 'lucide-react';

export const AuthPanel = () => {
  const [selectedTab, setSelectedTab] = useState('saas');

  const integrations = [
    { name: 'GitHub', icon: Github, color: 'text-gray-900' },
    { name: 'Bitbucket', icon: GitBranch, color: 'text-blue-600' },
    { name: 'Azure DevOps', icon: GitBranch, color: 'text-blue-500' },
    { name: 'GitLab', icon: GitBranch, color: 'text-orange-600' },
  ];

  return (
    <div className="flex items-center justify-center min-h-screen p-8">
      <Card className="w-full max-w-md shadow-card">
        <CardHeader className="text-center space-y-4">
          <div className="flex items-center justify-center space-x-2">
            <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
              <span className="text-primary-foreground font-bold text-sm">CA</span>
            </div>
            <CardTitle className="text-xl">Sign in to CodeAnt AI</CardTitle>
          </div>
          <CardDescription className="text-sm">
            14 days free trial • No card needed
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          <Tabs value={selectedTab} onValueChange={setSelectedTab} className="w-full">
            <TabsList className="grid grid-cols-2 w-full">
              <TabsTrigger value="saas" className="text-sm">SaaS</TabsTrigger>
              <TabsTrigger value="self-hosted" className="text-sm">Self Hosted</TabsTrigger>
            </TabsList>

            <TabsContent value="saas" className="space-y-4 mt-6">
              {integrations.map((integration) => (
                <Button
                  key={integration.name}
                  variant="outline"
                  className="w-full h-12 justify-center space-x-3 hover:bg-background-alt transition-colors"
                >
                  <integration.icon className={`w-5 h-5 ${integration.color}`} />
                  <span>Sign in with {integration.name}</span>
                </Button>
              ))}
            </TabsContent>

            <TabsContent value="self-hosted" className="space-y-4 mt-6">
              {integrations.slice(2).map((integration) => (
                <Button
                  key={integration.name}
                  variant="outline"
                  className="w-full h-12 justify-center space-x-3 hover:bg-background-alt transition-colors"
                >
                  <integration.icon className={`w-5 h-5 ${integration.color}`} />
                  <span>Sign in with {integration.name}</span>
                </Button>
              ))}
            </TabsContent>
          </Tabs>

          <div className="text-center text-xs text-muted-foreground space-y-2">
            <p>
              By signing up you agree to our{' '}
              <a href="#" className="text-primary hover:underline">
                Privacy Policy
              </a>
            </p>
            <p>
              Need help?{' '}
              <a href="#" className="text-primary hover:underline">
                Contact support
              </a>
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};