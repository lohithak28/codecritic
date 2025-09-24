import React from 'react';

export const EnterpriseLogos = () => {
  const companies = [
    'Akasa Air',
    'Commvault', 
    'Motoro',
    'Bajaj Finserv',
    'Cyient',
    'Sanas'
  ];

  return (
    <div className="w-full py-8">
      <div className="text-center mb-6">
        <p className="text-sm text-muted-foreground">Proven at enterprise scale</p>
      </div>
      <div className="flex justify-center items-center space-x-8 opacity-60">
        {companies.map((company, index) => (
          <div
            key={company}
            className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            {company}
          </div>
        ))}
      </div>
    </div>
  );
};