import React, { useState, useEffect, useRef, useCallback } from 'react';
import { HashRouter, Routes, Route, Link, useLocation, useNavigate, NavLink as RouterNavLink } from 'react-router-dom';
import { analyzeSkin } from './services/geminiService';
import { SkinAnalysisResponse, ScanHistoryItem, AnalysisMetric, RecommendedProduct, RoutineStep } from './types';
import { CameraIcon, HistoryIcon, SparklesIcon, InfoIcon, CheckCircleIcon, HomeIcon, TrashIcon, SwitchCameraIcon } from './components/Icons';
import HistoryChart from './components/HistoryChart';

// --- Cloud Storage Hook ---
// Replaces localStorage to sync data across devices.
// It assumes `window.aistudio.getUserData` and `window.aistudio.setUserData` are provided by the environment.
const useCloudStorage = <T,>(key: string, initialValue: T): [T, (value: T | ((val: T) => T)) => Promise<void>, boolean] => {
  const [storedValue, setStoredValue] = useState<T>(initialValue);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    let isMounted = true;
    const fetchData = async () => {
      try {
        // @ts-ignore - Assuming aistudio environment provides this
        if (window.aistudio && window.aistudio.getUserData) {
            // @ts-ignore
            const item = await window.aistudio.getUserData(key);
            if (isMounted) {
                setStoredValue(item ? JSON.parse(item) : initialValue);
            }
        } else {
             console.warn('Cloud storage is not available. Falling back to initial value.');
             if (isMounted) setStoredValue(initialValue);
        }
      } catch (error) {
        console.error("Error fetching user data:", error);
        if (isMounted) setStoredValue(initialValue);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };
    fetchData();
    return () => { isMounted = false; };
  }, [key]);

  const setValue = useCallback(async (value: T | ((val: T) => T)) => {
    try {
      const valueToStore = value instanceof Function ? value(storedValue) : value;
      setStoredValue(valueToStore);
      // @ts-ignore
       if (window.aistudio && window.aistudio.setUserData) {
         // @ts-ignore
        await window.aistudio.setUserData(key, JSON.stringify(valueToStore));
       }
    } catch (error) {
      console.error("Error setting user data:", error);
    }
  }, [key, storedValue]);

  return [storedValue, setValue, isLoading];
};


// --- Sub-Components defined in App.tsx to keep file count low ---

const LoadingSpinner: React.FC<{text?: string}> = ({text = "Analyzing..."}) => (
  <div className="flex flex-col items-center justify-center space-y-4">
    <div className="animate-spin rounded-full h-16 w-16 border-t-2 border-b-2 border-sky-500"></div>
    <p className="text-sky-600 font-semibold">{text}</p>
  </div>
);

const AnalysisCard: React.FC<{ title: string; metric: AnalysisMetric }> = ({ title, metric }) => {
  const scoreColor = metric.score > 7 ? 'text-red-500' : metric.score > 4 ? 'text-yellow-500' : 'text-green-500';
  return (
    <div className="bg-white p-4 rounded-lg shadow-md hover:shadow-lg transition-shadow">
      <h3 className="text-lg font-semibold text-slate-700">{title}</h3>
      <p className={`text-3xl font-bold my-2 ${scoreColor}`}>{metric.score}/10</p>
      <p className="text-sm text-slate-500">{metric.description}</p>
    </div>
  );
};

const RecommendationCard: React.FC<{ product: RecommendedProduct }> = ({ product }) => (
  <div className="bg-sky-50 p-4 rounded-lg border border-sky-200">
    <h4 className="font-bold text-sky-800">{product.name}</h4>
    <p className="text-sm font-medium text-sky-600 my-1">{product.type}</p>
    <p className="text-sm text-slate-600">{product.reason}</p>
  </div>
);

const RoutineStepCard: React.FC<{ step: RoutineStep }> = ({ step }) => (
    <div className="flex items-start space-x-3">
        <div className={`mt-1 flex-shrink-0 h-6 w-6 rounded-full flex items-center justify-center font-bold text-white ${step.time === 'Morning' ? 'bg-amber-500' : 'bg-indigo-500'}`}>
            {step.step}
        </div>
        <div>
            <p className="font-semibold text-slate-700">{step.action}</p>
            <p className="text-sm text-slate-500">{step.time}</p>
        </div>
    </div>
);


// --- Page Components ---

const HomePage = () => {
    const navigate = useNavigate();
    return (
        <div className="flex flex-col items-center justify-center text-center p-8 h-full">
            <SparklesIcon className="w-24 h-24 text-sky-500 mb-4" />
            <h1 className="text-4xl font-bold text-slate-800 mb-2">Welcome to AI Skin Scanner</h1>
            <p className="text-lg text-slate-600 max-w-xl mb-8">
                Get a personalized skin analysis and routine recommendations powered by AI. Start your journey to healthier skin today.
            </p>
            <button
                onClick={() => navigate('/scan')}
                className="bg-sky-500 text-white font-bold py-3 px-8 rounded-full hover:bg-sky-600 transition-colors shadow-lg flex items-center space-x-2 text-lg">
                <CameraIcon className="w-6 h-6" />
                <span>Start New Scan</span>
            </button>
        </div>
    );
}

const ScanPage: React.FC<{ onCapture: (image: string) => void }> = ({ onCapture }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [activeCameraIndex, setActiveCameraIndex] = useState(0);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
        streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    const startStream = async (deviceId?: string) => {
        stopStream();
        try {
            const constraints: MediaStreamConstraints = {
                video: deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'user' }
            };
            const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
            if (isMounted && videoRef.current) {
                videoRef.current.srcObject = mediaStream;
                streamRef.current = mediaStream;
                setError(null);
            } else {
                mediaStream.getTracks().forEach(track => track.stop());
            }
        } catch (err) {
            console.error("Error starting stream: ", err);
            if (isMounted) setError("Could not access the camera. Please check browser permissions.");
        }
    }

    const setupCameras = async () => {
      try {
        await navigator.mediaDevices.getUserMedia({ video: true }); // Request permission
        if (!isMounted) return;

        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoDevices = devices.filter(device => device.kind === 'videoinput');
        setCameras(videoDevices);
        
        if (videoDevices.length > 0) {
            startStream(videoDevices[activeCameraIndex].deviceId);
        } else {
            startStream(); // fallback to default
        }
      } catch (err) {
        console.error("Error setting up cameras: ", err);
        startStream(); // try default if enumeration fails
      }
    };

    setupCameras();

    return () => {
      isMounted = false;
      stopStream();
    };
  }, [activeCameraIndex, stopStream]);

  const handleSwitchCamera = () => {
    if (cameras.length > 1) {
      setActiveCameraIndex(prevIndex => (prevIndex + 1) % cameras.length);
    }
  };

  const handleCapture = () => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext('2d');
      if (context) {
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg');
        onCapture(dataUrl);
      }
    }
  };

  return (
    <div className="flex flex-col items-center p-4 h-full">
      <h2 className="text-2xl font-bold mb-4">Position Your Face</h2>
      <div className="relative w-full max-w-lg aspect-square bg-slate-200 rounded-lg overflow-hidden shadow-lg">
        <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover transform -scale-x-100"></video>
         <div className="absolute inset-0 border-8 border-white/50 rounded-lg pointer-events-none"></div>
      </div>
      <canvas ref={canvasRef} className="hidden"></canvas>
      {error && <p className="text-red-500 mt-4">{error}</p>}
      <div className="mt-6 flex items-center space-x-4">
        <button onClick={handleCapture} className="bg-sky-500 text-white font-bold py-3 px-6 rounded-full hover:bg-sky-600 transition-colors shadow-lg flex items-center space-x-2 disabled:bg-slate-400" disabled={!!error}>
          <CameraIcon className="w-6 h-6" />
          <span>Capture Image</span>
        </button>
        {cameras.length > 1 && (
            <button 
                onClick={handleSwitchCamera} 
                className="bg-slate-200 text-slate-700 p-3 rounded-full hover:bg-slate-300 transition-colors shadow-lg"
                title="Switch Camera"
                aria-label="Switch Camera"
            >
                <SwitchCameraIcon className="w-6 h-6" />
            </button>
        )}
      </div>
       <div className="mt-4 bg-sky-50 border border-sky-200 text-sky-800 p-3 rounded-lg flex items-start space-x-2 max-w-lg">
            <InfoIcon className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <p className="text-sm">For best results, ensure your face is well-lit and close to the camera. Remove any makeup or glasses.</p>
        </div>
    </div>
  );
};

const AnalysisResultPage: React.FC<{ 
    scanResult: SkinAnalysisResponse | null, 
    capturedImage: string,
    onSave: (result: SkinAnalysisResponse, image: string) => void
}> = ({ scanResult, capturedImage, onSave }) => {
    const navigate = useNavigate();

    const handleSaveAndFinish = () => {
        if(scanResult) {
            onSave(scanResult, capturedImage);
            navigate('/history');
        }
    }

    if (!scanResult) {
        return <div className="p-8 flex-grow flex items-center justify-center"><LoadingSpinner text="AI is analyzing your skin... This may take a moment."/></div>;
    }

    const { analysis, recommendations } = scanResult;

    return (
        <div className="p-4 md:p-8 space-y-8">
            <div className="text-center">
                 <h2 className="text-3xl font-bold text-slate-800">Your Skin Analysis Results</h2>
                 <p className="text-md text-slate-500">Here's what our AI discovered about your skin.</p>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <AnalysisCard title="Skin Tone" metric={analysis.skinTone} />
                <AnalysisCard title="Pore Visibility" metric={analysis.pores} />
                <AnalysisCard title="Acne" metric={analysis.acne} />
                <AnalysisCard title="Wrinkles" metric={analysis.wrinkles} />
            </div>

            <div>
                <h3 className="text-2xl font-bold text-slate-800 mb-4">AI-Powered Recommendations</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="space-y-4">
                        <h4 className="text-xl font-semibold">Suggested Products</h4>
                        {recommendations.products.map((p, i) => <RecommendationCard key={i} product={p} />)}
                    </div>
                    <div className="space-y-4">
                        <h4 className="text-xl font-semibold">Daily Routine</h4>
                        <div className="bg-white p-4 rounded-lg shadow-md space-y-4">
                            {recommendations.routine.sort((a,b) => a.time.localeCompare(b.time) || a.step - b.step).map((s, i) => <RoutineStepCard key={i} step={s} />)}
                        </div>
                    </div>
                </div>
            </div>

            <div className="text-center pt-4">
                <button
                    onClick={handleSaveAndFinish}
                    className="bg-green-500 text-white font-bold py-3 px-8 rounded-full hover:bg-green-600 transition-colors shadow-lg flex items-center space-x-2 text-lg mx-auto">
                    <CheckCircleIcon className="w-6 h-6" />
                    <span>Save Scan & View History</span>
                </button>
            </div>
        </div>
    );
}

const HistoryPage: React.FC<{ 
    history: ScanHistoryItem[], 
    onClearHistory: () => void,
    onDeleteItem: (id: string) => void 
}> = ({ history, onClearHistory, onDeleteItem }) => {
    const confirmDeleteAll = () => {
        if (window.confirm('Are you sure you want to delete all your scan history? This action cannot be undone.')) {
            onClearHistory();
        }
    }

    const confirmDeleteItem = (id: string) => {
        if (window.confirm('Are you sure you want to delete this scan? This action cannot be undone.')) {
            onDeleteItem(id);
        }
    }

    if (history.length === 0) {
        return (
            <div className="text-center p-8 flex flex-col items-center justify-center h-full">
                <HistoryIcon className="w-24 h-24 text-slate-400 mb-4" />
                <h2 className="text-2xl font-bold text-slate-700">No Scan History</h2>
                <p className="text-slate-500 mt-2">Start a new scan to track your skin's progress over time.</p>
            </div>
        )
    }

    return (
        <div className="p-4 md:p-8 space-y-8">
            <div className="flex justify-between items-center">
                <div/>
                <h2 className="text-3xl font-bold text-slate-800">Your Progress</h2>
                <button
                    onClick={confirmDeleteAll}
                    className="bg-red-50 text-red-500 p-2 rounded-full hover:bg-red-100 transition-colors"
                    title="Clear all history"
                    aria-label="Clear all history"
                >
                    <TrashIcon className="w-6 h-6" />
                </button>
            </div>
            <HistoryChart data={history} />
            
            <h3 className="text-2xl font-bold text-slate-800 text-center pt-4">Scan Details</h3>
            <div className="space-y-4">
            {history.map(item => (
                <div key={item.id} className="bg-white p-4 rounded-lg shadow-md flex flex-col md:flex-row items-center gap-4">
                    <img src={item.image} alt="Scan" className="w-32 h-32 object-cover rounded-md" />
                    <div className="flex-grow">
                        <p className="font-bold text-lg">{new Date(item.date).toLocaleString()}</p>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm mt-2">
                           <p><strong>Tone:</strong> {item.analysis.skinTone.score}/10</p>
                           <p><strong>Pores:</strong> {item.analysis.pores.score}/10</p>
                           <p><strong>Acne:</strong> {item.analysis.acne.score}/10</p>
                           <p><strong>Wrinkles:</strong> {item.analysis.wrinkles.score}/10</p>
                        </div>
                    </div>
                    <button
                        onClick={() => confirmDeleteItem(item.id)}
                        className="bg-red-50 text-red-500 p-2 rounded-full hover:bg-red-100 transition-colors md:ml-4 mt-2 md:mt-0"
                        title="Delete scan"
                        aria-label="Delete scan"
                    >
                        <TrashIcon className="w-5 h-5" />
                    </button>
                </div>
            ))}
            </div>
        </div>
    )
}

const GuideSection: React.FC<{ title: string, children: React.ReactNode }> = ({ title, children }) => (
    <section className="bg-white p-5 rounded-xl shadow-md transition-shadow hover:shadow-lg">
        <h3 className="text-xl font-bold text-sky-800 mb-4 flex items-center gap-2">
            <SparklesIcon className="w-5 h-5 text-sky-500" />
            {title}
        </h3>
        <div className="space-y-3 text-slate-600 prose prose-sky max-w-none">
            {children}
        </div>
    </section>
);

const UserGuidePage = () => (
    <div className="p-4 md:p-6 space-y-6 max-w-4xl mx-auto">
        <div className="text-center mb-8">
             <h2 className="text-3xl font-bold text-slate-800">How to Use AI Skin Scanner</h2>
             <p className="text-md text-slate-500 mt-2">Follow these tips to get accurate results and improve your skincare journey.</p>
        </div>

        <GuideSection title="Getting the Perfect Scan">
            <p>An accurate scan is the foundation of your analysis. For the best results, please follow these guidelines:</p>
            <ul className="list-none p-0 m-0 space-y-2">
                <li className="flex items-start gap-3"><CheckCircleIcon className="w-5 h-5 text-green-500 mt-1 flex-shrink-0" /><span><strong>Good Lighting:</strong> Use bright, even lighting. Natural daylight facing a window is ideal. Avoid shadows and harsh overhead lights.</span></li>
                <li className="flex items-start gap-3"><CheckCircleIcon className="w-5 h-5 text-green-500 mt-1 flex-shrink-0" /><span><strong>Clean Face:</strong> Make sure your face is clean and free of makeup, lotions, or sunscreen.</span></li>
                <li className="flex items-start gap-3"><CheckCircleIcon className="w-5 h-5 text-green-500 mt-1 flex-shrink-0" /><span><strong>Get Close:</strong> Position your face within the on-screen guide. The closer and clearer the image, the better the analysis.</span></li>
                <li className="flex items-start gap-3"><CheckCircleIcon className="w-5 h-5 text-green-500 mt-1 flex-shrink-0" /><span><strong>Stay Still:</strong> Hold your device steady and keep a neutral facial expression for a sharp, clear photo.</span></li>
            </ul>
        </GuideSection>

        <GuideSection title="Understanding Your Scores">
            <p>Each category is scored on a scale from 1 to 10. The score represents the severity of the condition, where a <strong>lower score is better.</strong></p>
            <div className="flex flex-col sm:flex-row gap-4 mt-4">
                <div className="flex-1 text-center p-3 bg-green-50 border border-green-200 rounded-md">
                    <p className="font-bold text-green-700">Scores 1-4 (Good)</p>
                    <p className="text-sm text-green-600">Indicates minimal or no concern in this area.</p>
                </div>
                 <div className="flex-1 text-center p-3 bg-yellow-50 border border-yellow-200 rounded-md">
                    <p className="font-bold text-yellow-700">Scores 5-7 (Moderate)</p>
                    <p className="text-sm text-yellow-600">Indicates some concern that can be addressed.</p>
                </div>
                 <div className="flex-1 text-center p-3 bg-red-50 border border-red-200 rounded-md">
                    <p className="font-bold text-red-700">Scores 8-10 (High Concern)</p>
                    <p className="text-sm text-red-600">Indicates a more significant issue to focus on.</p>
                </div>
            </div>
        </GuideSection>
        
        <GuideSection title="Interpreting Recommendations">
            <p>The AI provides personalized product and routine suggestions based on your unique scan results. </p>
            <ul className="list-disc pl-5">
                <li><strong>Product Suggestions:</strong> These are types of products (e.g., "Salicylic Acid Cleanser") that could benefit your skin. Look for products with the suggested active ingredients.</li>
                <li><strong>Daily Routine:</strong> A simple step-by-step guide for morning and evening. Consistency is key to seeing results!</li>
            </ul>
        </GuideSection>

         <GuideSection title="Tracking Your Progress">
            <p>Use the <strong>History</strong> tab to see your progress. Each scan you save is recorded, allowing you to:</p>
            <ul className="list-disc pl-5">
                <li>View a chart of how your scores for Acne, Wrinkles, and Pores change over time.</li>
                <li>See past scan images and their detailed analysis.</li>
            </ul>
            <p>Regular scans (e.g., weekly) can help you understand what's working and motivate you on your skincare journey.</p>
        </GuideSection>
    </div>
);

// --- Main App Component ---

const App = () => {
    return (
      <HashRouter>
        <MainApp />
      </HashRouter>
    );
}

const MainApp = () => {
    const [history, setHistory, isHistoryLoading] = useCloudStorage<ScanHistoryItem[]>('skinScanHistory', []);
    const [capturedImage, setCapturedImage] = useState<string | null>(null);
    const [analysisResult, setAnalysisResult] = useState<SkinAnalysisResponse | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const navigate = useNavigate();

    const handleCapture = useCallback(async (imageDataUrl: string) => {
        const base64Image = imageDataUrl.split(',')[1];
        setCapturedImage(imageDataUrl);
        setAnalysisResult(null);
        setError(null);
        setIsLoading(true);
        navigate('/result');

        try {
            const result = await analyzeSkin(base64Image);
            setAnalysisResult(result);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'An unknown error occurred.');
        } finally {
            setIsLoading(false);
        }
    }, [navigate]);

    const handleSave = async (result: SkinAnalysisResponse, image: string) => {
        const newHistoryItem: ScanHistoryItem = {
            id: new Date().toISOString(),
            date: new Date().toISOString(),
            image: image,
            analysis: result.analysis
        };
        await setHistory(prevHistory => [newHistoryItem, ...prevHistory]);
    };

    const handleClearHistory = async () => {
        await setHistory([]);
    }

    const handleDeleteItem = async (id: string) => {
        await setHistory(prevHistory => prevHistory.filter(item => item.id !== id));
    };
    
    if (isHistoryLoading) {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center">
                <LoadingSpinner text="Loading your history..." />
            </div>
        );
    }

    const navLinkClasses = ({isActive}: {isActive: boolean}) => `flex flex-col items-center justify-center p-2 rounded-md transition-colors ${isActive ? 'text-sky-500 bg-sky-100' : 'text-slate-500 hover:bg-slate-100'}`;

    return (
        <div className="min-h-screen bg-slate-50 flex flex-col">
            <header className="bg-white/80 backdrop-blur-md shadow-sm sticky top-0 z-10">
                <div className="container mx-auto px-4 py-3 flex justify-between items-center">
                    <Link to="/" className="flex items-center space-x-2">
                        <SparklesIcon className="w-8 h-8 text-sky-500" />
                        <span className="text-xl font-bold text-slate-800 hidden sm:block">AI Skin Scanner</span>
                    </Link>
                </div>
            </header>

            <main className="flex-grow container mx-auto px-4 py-4">
                <Routes>
                    <Route path="/" element={<HomePage />} />
                    <Route path="/scan" element={<ScanPage onCapture={handleCapture} />} />
                    <Route path="/result" element={
                        isLoading 
                        ? <div className="p-8 flex-grow flex items-center justify-center"><LoadingSpinner text="AI is analyzing your skin... This may take a moment."/></div> 
                        : error 
                        ? <div className="text-center p-8 text-red-500">Error: {error}</div>
                        : <AnalysisResultPage scanResult={analysisResult} capturedImage={capturedImage!} onSave={handleSave} />
                    } />
                    <Route path="/history" element={<HistoryPage history={history} onClearHistory={handleClearHistory} onDeleteItem={handleDeleteItem} />} />
                    <Route path="/guide" element={<UserGuidePage />} />
                </Routes>
            </main>
            
            <footer className="bg-white/80 backdrop-blur-md shadow-t sticky bottom-0 z-10 border-t border-slate-200">
                <nav className="container mx-auto px-4 py-2 grid grid-cols-4 gap-2">
                    <RouterNavLink to="/" className={navLinkClasses}>
                        <HomeIcon className="w-6 h-6" />
                        <span className="text-xs font-medium">Home</span>
                    </RouterNavLink>
                    <RouterNavLink to="/scan" className={navLinkClasses}>
                        <CameraIcon className="w-6 h-6" />
                        <span className="text-xs font-medium">Scan</span>
                    </RouterNavLink>
                    <RouterNavLink to="/history" className={navLinkClasses}>
                        <HistoryIcon className="w-6 h-6" />
                        <span className="text-xs font-medium">History</span>
                    </RouterNavLink>
                    <RouterNavLink to="/guide" className={navLinkClasses}>
                        <InfoIcon className="w-6 h-6" />
                        <span className="text-xs font-medium">Guide</span>
                    </RouterNavLink>
                </nav>
            </footer>
        </div>
    );
}

export default App;