import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'অপ্রত্যাশিত ত্রুটি ঘটেছে।' };
  }

  componentDidCatch(error: Error): void {
    console.error('Portal UI Error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FBF9F5] dark:bg-[#111110] p-6 text-[#1C1917] dark:text-[#F2EFE9]">
          <div className="max-w-md w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] p-8 space-y-4">
            <h2 className="font-editorial text-2xl font-bold">পৃষ্ঠাটি লোড করতে সমস্যা হয়েছে</h2>
            <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
              {this.state.message}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 text-sm font-medium bg-[#9A3412] text-white hover:bg-[#7C2D12] transition-colors cursor-pointer"
            >
              আবার চেষ্টা করুন
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
