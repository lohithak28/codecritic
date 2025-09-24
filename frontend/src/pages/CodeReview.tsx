import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
// @ts-ignore
import { ArrowLeft, Upload, Github, Folder, Code, Send, ThumbsUp, ThumbsDown } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

const CodeReview = () => {
  const [code, setCode] = useState('');
  const [review, setReview] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();

  const handleSubmit = async () => {
    if (!code.trim()) {
      toast({
        title: "No Code Provided",
        description: "Please enter some code to review",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);
    
    // Mock AI review response
    setTimeout(() => {
      setReview({
        severity: 'Medium',
        issues: [
          {
            line: 5,
            type: 'Code Quality',
            message: 'Consider using more descriptive variable names',
            suggestion: 'Rename "x" to "userInput" for better readability'
          },
          {
            line: 12,
            type: 'Performance',
            message: 'This loop could be optimized',
            suggestion: 'Use Array.map() instead of for loop for better performance'
          },
          {
            line: 18,
            type: 'Security',
            message: 'Potential XSS vulnerability',
            suggestion: 'Sanitize user input before rendering'
          }
        ],
        score: 7.5,
        timeSpent: '2.3 seconds'
      });
      setIsLoading(false);
    }, 2000);
  };

  const handleAcceptSuggestion = (index: number) => {
    toast({
      title: "Suggestion Accepted",
      description: "The suggestion has been accepted and logged",
    });
  };

  const handleRejectSuggestion = (index: number) => {
    toast({
      title: "Suggestion Rejected",
      description: "The suggestion has been rejected and logged",
    });
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <Link to="/dashboard">
              <Button variant="outline" size="sm">
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back
              </Button>
            </Link>
            <div className="flex items-center space-x-2">
              <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
                <span className="text-primary-foreground font-bold text-sm">CC</span>
              </div>
              <h1 className="text-xl font-semibold">Code Review Chat</h1>
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-6xl">
        <div className="grid lg:grid-cols-2 gap-8">
          {/* Input Section */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Code className="w-5 h-5" />
                <span>Submit Code for Review</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <Tabs defaultValue="paste" className="w-full">
                <TabsList className="grid w-full grid-cols-4">
                  <TabsTrigger value="paste">Paste Code</TabsTrigger>
                  <TabsTrigger value="file">Upload File</TabsTrigger>
                  <TabsTrigger value="folder">Upload Folder</TabsTrigger>
                  <TabsTrigger value="github">GitHub Repo</TabsTrigger>
                </TabsList>
                
                <TabsContent value="paste" className="space-y-4">
                  <Textarea
                    placeholder="Paste your code here..."
                    className="min-h-[400px] font-mono text-sm"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                  />
                </TabsContent>
                
                <TabsContent value="file" className="space-y-4">
                  <div className="border-2 border-dashed border-border rounded-lg p-8 text-center">
                    <Upload className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
                    <p className="text-muted-foreground">Click to upload files or drag and drop</p>
                    <Button variant="outline" className="mt-4">
                      Choose Files
                    </Button>
                  </div>
                </TabsContent>
                
                <TabsContent value="folder" className="space-y-4">
                  <div className="border-2 border-dashed border-border rounded-lg p-8 text-center">
                    <Folder className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
                    <p className="text-muted-foreground">Upload entire project folder</p>
                    <Button variant="outline" className="mt-4">
                      Choose Folder
                    </Button>
                  </div>
                </TabsContent>
                
                <TabsContent value="github" className="space-y-4">
                  <div className="space-y-4">
                    <div className="flex items-center space-x-2">
                      <Github className="w-5 h-5" />
                      <span className="font-medium">GitHub Repository</span>
                    </div>
                    <input
                      type="url"
                      placeholder="https://github.com/username/repository"
                      className="w-full px-3 py-2 border border-border rounded-md"
                    />
                  </div>
                </TabsContent>
              </Tabs>

              <Button 
                onClick={handleSubmit} 
                className="w-full" 
                disabled={isLoading}
              >
                {isLoading ? (
                  <div className="flex items-center space-x-2">
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Analyzing...</span>
                  </div>
                ) : (
                  <div className="flex items-center space-x-2">
                    <Send className="w-4 h-4" />
                    <span>Submit for Review</span>
                  </div>
                )}
              </Button>
            </CardContent>
          </Card>

          {/* Results Section */}
          <Card>
            <CardHeader>
              <CardTitle>Review Results</CardTitle>
            </CardHeader>
            <CardContent>
              {!review ? (
                <div className="text-center py-12">
                  <Code className="w-16 h-16 mx-auto mb-4 text-muted-foreground" />
                  <p className="text-muted-foreground">Submit code to see AI review results</p>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Summary */}
                  <div className="grid grid-cols-3 gap-4">
                    <div className="text-center">
                      <div className="text-2xl font-bold text-primary">{review.score}/10</div>
                      <div className="text-sm text-muted-foreground">Quality Score</div>
                    </div>
                    <div className="text-center">
                      <div className="text-2xl font-bold text-orange-500">{review.severity}</div>
                      <div className="text-sm text-muted-foreground">Severity</div>
                    </div>
                    <div className="text-center">
                      <div className="text-2xl font-bold text-green-500">{review.timeSpent}</div>
                      <div className="text-sm text-muted-foreground">Analysis Time</div>
                    </div>
                  </div>

                  {/* Issues */}
                  <div className="space-y-4">
                    <h3 className="font-semibold">Issues Found ({review.issues.length})</h3>
                    {review.issues.map((issue: any, index: number) => (
                      <Card key={index} className="border-l-4 border-l-orange-500">
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <div className="flex items-center space-x-2 mb-2">
                                <span className="text-sm font-medium text-orange-600">Line {issue.line}</span>
                                <span className="text-xs bg-orange-100 text-orange-700 px-2 py-1 rounded">
                                  {issue.type}
                                </span>
                              </div>
                              <p className="text-sm text-foreground mb-2">{issue.message}</p>
                              <p className="text-sm text-muted-foreground italic">
                                Suggestion: {issue.suggestion}
                              </p>
                            </div>
                          </div>
                          
                          <div className="flex items-center space-x-2 mt-4">
                            <Button 
                              size="sm" 
                              variant="outline"
                              onClick={() => handleAcceptSuggestion(index)}
                            >
                              <ThumbsUp className="w-4 h-4 mr-1" />
                              Accept
                            </Button>
                            <Button 
                              size="sm" 
                              variant="outline"
                              onClick={() => handleRejectSuggestion(index)}
                            >
                              <ThumbsDown className="w-4 h-4 mr-1" />
                              Reject
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
};

export default CodeReview;