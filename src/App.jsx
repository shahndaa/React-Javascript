import React, { useState, useEffect, createContext, useContext } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc } from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { PlusCircle, FileText, ArrowLeft, Edit, Trash2, Save, XCircle, UploadCloud, Loader2 } from 'lucide-react';

// Tailwind CSS CDN (included directly for Canvas environments)
// Ensure this is loaded in your HTML file's <head> section if running locally
// <script src="https://cdn.tailwindcss.com"></script>

// Context for Firebase services and user information
const FirebaseContext = createContext(null);

// Utility function to convert Base64 to ArrayBuffer (useful if displaying PDFs directly from base64)
const base64ToArrayBuffer = (base64) => {
    const binaryString = window.atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
};

// Firebase Provider component to initialize Firebase and manage auth state
const FirebaseProvider = ({ children }) => {
    const [db, setDb] = useState(null);
    const [auth, setAuth] = useState(null);
    const [storage, setStorage] = useState(null);
    const [userId, setUserId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [isDemoMode, setIsDemoMode] = useState(false); // New state to track demo mode

    useEffect(() => {
        const initializeFirebase = async () => {
            try {
                let firebaseConfig = {};
                // __firebase_config is a mandatory global variable provided by the Canvas environment.
                if (typeof __firebase_config !== 'undefined' && __firebase_config) {
                    firebaseConfig = JSON.parse(__firebase_config);
                } else {
                    // DEMO MODE: If firebase config is not provided, run in demo mode.
                    console.warn('Firebase configuration (__firebase_config) is missing or empty. Running in DEMO MODE.');
                    setIsDemoMode(true);
                    setDb('demo');
                    setAuth('demo');
                    setStorage('demo');
                    setUserId('demo-user'); // Assign a consistent demo user ID
                    setLoading(false);
                    return; // Exit early for demo mode
                }

                if (Object.keys(firebaseConfig).length === 0) {
                    throw new Error('Firebase configuration is empty after parsing.');
                }

                const app = initializeApp(firebaseConfig);
                const authInstance = getAuth(app);
                const dbInstance = getFirestore(app);
                const storageInstance = getStorage(app);

                setAuth(authInstance);
                setDb(dbInstance);
                setStorage(storageInstance);

                // __initial_auth_token is a mandatory global variable provided by the Canvas environment.
                if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
                    await signInWithCustomToken(authInstance, __initial_auth_token);
                } else {
                    await signInAnonymously(authInstance);
                }

                onAuthStateChanged(authInstance, (user) => {
                    if (user) {
                        setUserId(user.uid);
                    } else {
                        setUserId(null);
                    }
                    setLoading(false); // Auth state observed, stop loading
                });

            } catch (err) {
                console.error('Firebase initialization error:', err);
                setError(err.message || "An unknown error occurred during Firebase initialization.");
                // If there's an error, still try to fall back to demo mode gracefully
                setIsDemoMode(true);
                setDb('demo');
                setAuth('demo');
                setStorage('demo');
                setUserId('demo-user-error');
                setLoading(false);
            }
        };

        initializeFirebase();
    }, []);

    const value = {
        db,
        auth,
        storage,
        userId,
        loading,
        error,
        isDemoMode,
    };

    return (
        <FirebaseContext.Provider value={value}>
            {children}
        </FirebaseContext.Provider>
    );
};

// Custom hook to use Firebase context
const useFirebase = () => useContext(FirebaseContext);

// Project Card Component
const ProjectCard = ({ project, onSelectProject }) => (
    <div
        className="bg-gray-800 border border-gray-700 rounded-xl p-6 cursor-pointer hover:bg-gray-750 transition-all duration-200 hover:border-blue-500 shadow-md hover:shadow-lg transform hover:-translate-y-1"
        onClick={() => onSelectProject(project)}
    >
        <div className="flex items-center justify-between mb-3">
            <h3 className="text-xl font-semibold text-white truncate w-full pr-2">
                {project.title}
            </h3>
            <FileText className="h-5 w-5 text-blue-400 flex-shrink-0" />
        </div>
        <p className="text-gray-400 text-sm line-clamp-3 mb-3 leading-relaxed">
            {project.description}
        </p>
        <div className="flex items-center justify-between text-xs text-gray-500 mt-2">
            <span>
                {project.createdAt ? new Date(project.createdAt.toDate()).toLocaleDateString() : 'N/A'}
            </span>
            {project.pdfPath && (
                <span className="text-green-400 font-medium">PDF Attached</span>
            )}
        </div>
    </div>
);

// Project Detail View Component
const ProjectDetail = ({ project, onBack, onEdit, onDelete }) => {
    const { storage, isDemoMode } = useFirebase(); // Get isDemoMode from context
    const [pdfUrl, setPdfUrl] = useState(null); // Changed from pdfContent to pdfUrl
    const [loadingPdf, setLoadingPdf] = useState(false);
    const [pdfError, setPdfError] = useState(null);

    useEffect(() => {
        const fetchPdf = async () => {
            if (project && project.pdfPath && storage && !isDemoMode) {
                setLoadingPdf(true);
                setPdfError(null);
                try {
                    const url = await getDownloadURL(ref(storage, project.pdfPath));
                    setPdfUrl(url); // Set the direct URL
                } catch (error) {
                    console.error("Error fetching PDF:", error);
                    setPdfError("Failed to load PDF. It might be missing or corrupted.");
                } finally {
                    setLoadingPdf(false);
                }
            } else if (isDemoMode && project.pdfPath) {
                // In demo mode, pdfPath would just be a string like 'demo-pdf-path'
                setPdfUrl(null); // No real PDF to display in demo mode
                setPdfError("PDF preview not available in demo mode.");
            } else {
                setPdfUrl(null);
            }
        };
        fetchPdf();
    }, [project, storage, isDemoMode]); // Added isDemoMode to dependencies

    if (!project) {
        return (
            <div className="p-8 text-center text-gray-400 flex flex-col items-center justify-center h-full">
                <FileText className="h-16 w-16 text-gray-600 mb-4" />
                <p className="text-xl">Select an idea from the list to view its details.</p>
            </div>
        );
    }

    return (
        <div className="p-6 sm:p-8 bg-gray-900 rounded-xl shadow-2xl max-w-5xl mx-auto min-h-[calc(100vh-160px)] flex flex-col">
            <button
                onClick={onBack}
                className="mb-8 flex items-center text-blue-400 hover:text-blue-300 transition-colors duration-200 font-medium group"
            >
                <ArrowLeft className="h-5 w-5 mr-3 group-hover:-translate-x-1 transition-transform" />
                Back to All Ideas
            </button>

            <h2 className="text-4xl font-extrabold text-white mb-6 leading-tight">{project.title}</h2>
            <p className="text-gray-300 text-lg mb-8 whitespace-pre-wrap leading-relaxed">{project.description}</p>

            {loadingPdf && (
                <div className="flex items-center justify-center p-8 bg-gray-800 rounded-lg">
                    <Loader2 className="h-8 w-8 animate-spin text-blue-400 mr-3" />
                    <p className="text-blue-400 text-lg">Loading associated document...</p>
                </div>
            )}
            {pdfError && <p className="text-red-400 p-4 bg-red-900/30 rounded-lg">{pdfError}</p>}
            {pdfUrl && (
                <div className="mt-8 p-6 bg-gray-800 rounded-lg border border-gray-700 flex-grow flex flex-col">
                    <h3 className="text-2xl font-semibold text-white mb-4 flex items-center">
                        <FileText className="h-6 w-6 mr-3 text-indigo-400" />
                        Associated Project Document
                    </h3>
                    <div className="w-full flex-grow">
                        <iframe
                            src={pdfUrl} // Use the direct URL
                            className="w-full h-full border border-gray-700 rounded-md"
                            title={`${project.title} PDF`}
                            loading="lazy" // Add lazy loading for iframes
                        >
                            <p className="text-gray-400">Your browser does not support iframes. Please download the PDF.</p>
                            <a href={pdfUrl} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">
                                Download PDF
                            </a>
                        </iframe>
                    </div>
                </div>
            )}
            {isDemoMode && project.pdfPath && !pdfUrl && !pdfError && (
                 <div className="mt-8 p-6 bg-gray-800 rounded-lg border border-gray-700 flex flex-col">
                    <h3 className="text-2xl font-semibold text-white mb-4 flex items-center">
                        <FileText className="h-6 w-6 mr-3 text-indigo-400" />
                        Associated Project Document
                    </h3>
                    <p className="text-gray-400">PDFs are not stored or displayed in demo mode.</p>
                    <p className="text-gray-500 text-sm mt-2">To use PDF functionality, please provide a valid Firebase configuration.</p>
                 </div>
            )}

            <div className="mt-10 flex flex-col sm:flex-row justify-end space-y-4 sm:space-y-0 sm:space-x-4">
                <button
                    onClick={() => onEdit(project)}
                    className="flex items-center justify-center px-8 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-all duration-200 shadow-lg hover:shadow-xl transform hover:-translate-y-0.5"
                >
                    <Edit className="h-5 w-5 mr-2" />
                    Edit Idea
                </button>
                <button
                    onClick={() => onDelete(project.id)}
                    className="flex items-center justify-center px-8 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-all duration-200 shadow-lg hover:shadow-xl transform hover:-translate-y-0.5"
                >
                    <Trash2 className="h-5 w-5 mr-2" />
                    Delete Idea
                </button>
            </div>
        </div>
    );
};

// Project Form Component (for Add/Edit)
const ProjectForm = ({ project, onClose, onSave }) => {
    const [title, setTitle] = useState(project ? project.title : '');
    const [description, setDescription] = useState(project ? project.description : '');
    const [pdfFile, setPdfFile] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const { isDemoMode } = useFirebase(); // Get isDemoMode from context

    useEffect(() => {
        // Populate form if editing existing project
        if (project) {
            setTitle(project.title);
            setDescription(project.description);
            // Don't set pdfFile directly, as it's a File object, not a path
            // The existing pdfPath will be shown as text.
        }
    }, [project]);


    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        if (!title.trim() || !description.trim()) {
            setError("Title and Description cannot be empty.");
            setLoading(false);
            return;
        }

        try {
            await onSave({
                id: project ? project.id : null,
                title,
                description,
                pdfFile,
            });
            onClose(); // Close form after successful save
        } catch (err) {
            console.error("Error saving project:", err);
            setError("Failed to save project. " + err.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-gray-950 bg-opacity-80 flex items-center justify-center z-50 p-4 animate-fade-in">
            <div className="bg-gray-800 p-8 rounded-xl shadow-2xl w-full max-w-2xl transform scale-95 animate-scale-up border border-gray-700">
                <h2 className="text-3xl font-bold text-white mb-6 text-center">{project ? 'Edit Project Idea' : 'Add New Project Idea'}</h2>
                <form onSubmit={handleSubmit} className="space-y-6">
                    <div>
                        <label htmlFor="title" className="block text-gray-200 text-base font-semibold mb-2">Project Title</label>
                        <input
                            type="text"
                            id="title"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            className="w-full p-3 rounded-lg bg-gray-700 border border-gray-600 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                            placeholder="e.g., AI-Powered Emergency Triage System"
                            required
                        />
                    </div>
                    <div>
                        <label htmlFor="description" className="block text-gray-200 text-base font-semibold mb-2">Description</label>
                        <textarea
                            id="description"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            rows="10"
                            className="w-full p-3 rounded-lg bg-gray-700 border border-gray-600 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all resize-y"
                            placeholder="Provide a detailed description of your project idea, including its goals, components, and technologies..."
                            required
                        ></textarea>
                    </div>
                    <div>
                        <label htmlFor="pdf" className="block text-gray-200 text-base font-semibold mb-2">Upload PDF (Optional)</label>
                        <input
                            type="file"
                            id="pdf"
                            accept=".pdf"
                            onChange={(e) => setPdfFile(e.target.files[0])}
                            className="block w-full text-sm text-gray-300
                                file:mr-4 file:py-2 file:px-4
                                file:rounded-full file:border-0
                                file:text-sm file:font-semibold
                                file:bg-blue-500 file:text-white
                                hover:file:bg-blue-600 transition-colors cursor-pointer"
                            disabled={isDemoMode} // Disable PDF upload in demo mode
                        />
                        {isDemoMode && (
                             <p className="text-yellow-400 text-sm mt-2">PDF upload is disabled in demo mode.</p>
                        )}
                        {project?.pdfPath && !pdfFile && !isDemoMode && (
                            <p className="text-gray-400 text-sm mt-2 flex items-center">
                                <FileText className="h-4 w-4 mr-1" /> Current PDF: <span className="font-medium ml-1">{project.pdfPath.split('/').pop()}</span>
                            </p>
                        )}
                        {pdfFile && (
                             <p className="text-gray-400 text-sm mt-2 flex items-center">
                                <UploadCloud className="h-4 w-4 mr-1" /> New PDF selected: <span className="font-medium ml-1">{pdfFile.name}</span>
                             </p>
                        )}
                    </div>
                    {error && <p className="text-red-400 text-sm bg-red-900/30 p-3 rounded-lg flex items-center"><XCircle className="h-5 w-5 mr-2" />{error}</p>}
                    <div className="flex justify-end space-x-4 pt-4">
                        <button
                            type="button"
                            onClick={onClose}
                            className="flex items-center px-6 py-3 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-all duration-200 shadow-md hover:shadow-lg transform hover:-translate-y-0.5"
                            disabled={loading}
                        >
                            <XCircle className="h-5 w-5 mr-2" />
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="flex items-center px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-all duration-200 shadow-md hover:shadow-lg transform hover:-translate-y-0.5"
                            disabled={loading || (isDemoMode && pdfFile)} // Disable if uploading PDF in demo mode
                        >
                            {loading ? <Loader2 className="h-5 w-5 mr-2 animate-spin" /> : <Save className="h-5 w-5 mr-2" />}
                            {loading ? 'Saving...' : 'Save Idea'}
                        </button>
                    </div>
                </form>
            </div>
            {/* Custom CSS for modal animations */}
            <style>{`
                @keyframes fadeIn {
                    from { opacity: 0; }
                    to { opacity: 1; }
                }
                @keyframes scaleUp {
                    from { transform: scale(0.95); opacity: 0.8; }
                    to { transform: scale(1); opacity: 1; }
                }
                .animate-fade-in {
                    animation: fadeIn 0.3s ease-out forwards;
                }
                .animate-scale-up {
                    animation: scaleUp 0.3s ease-out forwards;
                }
            `}</style>
        </div>
    );
};

// Main App Component (now named ProjectIdeasHub for clarity within the file)
const ProjectIdeasHub = () => {
    const { db, storage, userId, loading, error, isDemoMode } = useFirebase();
    const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id'; // Fallback for local dev/testing

    const [projects, setProjects] = useState([]);
    const [selectedProject, setSelectedProject] = useState(null);
    const [showForm, setShowForm] = useState(false);
    const [projectToEdit, setProjectToEdit] = useState(null); // Holds project data when editing
    const [appMessage, setAppMessage] = useState(''); // For user feedback
    const [messageType, setMessageType] = useState('info'); // 'info', 'success', 'error'

    // Function to display messages to the user
    const displayMessage = (message, type = 'info') => {
        setAppMessage(message);
        setMessageType(type);
        setTimeout(() => setAppMessage(''), 5000); // Clear message after 5 seconds
    };

    // Firestore collection path for public data
    const getProjectsCollectionRef = () => {
        if (!db || isDemoMode) return null; // Return null if in demo mode
        // The collection path for public data MUST be /artifacts/{appId}/public/data/{your_collection_name}
        return collection(db, `artifacts/${appId}/public/data/graduation_projects`);
    };

    // Effect to fetch projects in real-time or load demo data
    useEffect(() => {
        if (loading) return; // Wait until Firebase/Demo mode initialization is complete

        if (isDemoMode) {
            // Load demo data if in demo mode
            setProjects([
                {
                    id: 'demo-1',
                    title: 'AI-Powered Emergency Triage System',
                    description: 'This project aims to develop an intelligent AI system for hospital emergency departments to accelerate patient triage and routing. It leverages AI and computer vision to prioritize entry, determine appropriate hospital destinations (ICU, standard care, etc.), identify potential primary health problems, and suggest medical specialties. This reduces response time, improves care quality, and saves lives by mitigating risks of severe conditions.',
                    createdAt: { toDate: () => new Date('2024-03-10T10:00:00Z') }, // Use Z for UTC to avoid timezone issues
                    createdBy: 'demo-user',
                    pdfPath: 'demo-pdf-path-1', // A placeholder path for demo
                },
                {
                    id: 'demo-2',
                    title: 'Smart Child Growth Monitoring System',
                    description: 'A system for monitoring child growth and development, including weight and height tracking against WHO standards, personalized meal suggestions based on age and health, and immunization schedule tracking. Integrates data from various reliable datasets for nutrition and vaccinations.',
                    createdAt: { toDate: () => new Date('2024-02-20T14:30:00Z') },
                    createdBy: 'demo-user',
                    pdfPath: null,
                },
                {
                    id: 'demo-3',
                    title: 'DetectaVio: Smart Surveillance for Violence & Fire Detection',
                    description: 'An AI-powered smart surveillance system designed for early detection of violent behavior, weapon presence, and fire outbreaks in public and private spaces. Features include intelligent detection using YOLO and TensorFlow, early fire warning via thermal analysis, missing children search using face recognition, and instant Firebase Cloud Messaging alerts.',
                    createdAt: { toDate: () => new Date('2024-01-05T09:15:00Z') },
                    createdBy: 'demo-user',
                    pdfPath: 'demo-pdf-path-3',
                },
            ]);
            displayMessage("Running in demo mode. Data is not saved permanently.", 'info');
            return;
        }

        const projectsRef = getProjectsCollectionRef();
        if (!projectsRef) {
            displayMessage("Firestore collection reference not available (not in demo mode but DB is null).", 'error');
            return;
        }

        const unsubscribe = onSnapshot(projectsRef, (snapshot) => {
            const projectsData = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data(),
            }));
            setProjects(projectsData);
            displayMessage("Projects loaded successfully from Firebase.", 'success');
        }, (err) => {
            console.error("Error fetching projects:", err);
            displayMessage("Failed to load projects from Firebase. Check console for details.", 'error');
        });

        return () => unsubscribe();
    }, [db, loading, appId, isDemoMode]); // Added isDemoMode to dependencies

    const handleSaveProject = async ({ id, title, description, pdfFile }) => {
        if (isDemoMode) {
            // Simulate save in demo mode
            const newProject = {
                id: id || `demo-${Date.now()}`, // Generate unique ID for new demo projects
                title,
                description,
                pdfPath: pdfFile ? `demo-pdf-${Date.now()}` : (projectToEdit?.pdfPath || null), // Simulate PDF presence
                createdAt: { toDate: () => new Date() },
                createdBy: userId,
            };

            if (id) {
                setProjects(prev => prev.map(p => p.id === id ? { ...p, ...newProject } : p));
                displayMessage("Project updated in demo mode!", 'success');
            } else {
                setProjects(prev => [newProject, ...prev]);
                displayMessage("Project added in demo mode!", 'success');
            }
            return;
        }

        const projectsRef = getProjectsCollectionRef();
        if (!projectsRef || !storage || !userId) {
            throw new Error("Application services not ready. Please try again.");
        }

        let pdfPath = null;
        if (pdfFile) {
            try {
                const storageRef = ref(storage, `project_pdfs/${userId}/${Date.now()}_${pdfFile.name}`);
                await uploadBytes(storageRef, pdfFile);
                pdfPath = storageRef.fullPath;
            } catch (pdfUploadError) {
                console.error("Error uploading PDF:", pdfUploadError);
                throw new Error("Failed to upload PDF. Please try again.");
            }
        } else if (id && projectToEdit?.pdfPath) {
            // If editing and no new PDF selected, retain existing PDF path
            pdfPath = projectToEdit.pdfPath;
        }


        const projectData = {
            title,
            description,
            // Only update pdfPath if a new file was uploaded or if it's an existing project with a PDF
            pdfPath: pdfPath || null, // Ensure pdfPath is null if no PDF
            updatedAt: new Date(),
        };

        try {
            if (id) {
                const projectDocRef = doc(db, `artifacts/${appId}/public/data/graduation_projects`, id);
                await updateDoc(projectDocRef, projectData);
                displayMessage("Project updated successfully!", 'success');
            } else {
                await addDoc(projectsRef, {
                    ...projectData,
                    createdAt: new Date(),
                    createdBy: userId,
                });
                displayMessage("Project added successfully!", 'success');
            }
        } catch (saveError) {
            console.error("Error saving project data to Firestore:", saveError);
            throw new Error("Failed to save project data. " + saveError.message);
        }
    };

    const handleDeleteProject = async (projectId) => {
        if (isDemoMode) {
            setProjects(prev => prev.filter(p => p.id !== projectId));
            setSelectedProject(null);
            displayMessage("Project deleted in demo mode!", 'success');
            return;
        }

        if (!db) return;

        const isConfirmed = window.confirm("Are you sure you want to delete this project idea? This action cannot be undone.");
        if (!isConfirmed) {
            return;
        }

        try {
            const projectDocRef = doc(db, `artifacts/${appId}/public/data/graduation_projects`, projectId);
            await deleteDoc(projectDocRef);
            setSelectedProject(null);
            displayMessage("Project deleted successfully!", 'success');
        } catch (err) {
            console.error("Error deleting project:", err);
            displayMessage("Failed to delete project. Please try again.", 'error');
        }
    };

    // Callback for ProjectForm to set initial values for editing
    const handleEditClick = (project) => {
        setProjectToEdit(project);
        setShowForm(true);
    };

    // Reset form states
    const resetForm = () => {
        setProjectToEdit(null);
        setShowForm(false);
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen bg-gray-950 text-white">
                <Loader2 className="h-16 w-16 animate-spin text-blue-500 mb-4" />
                <div className="text-2xl font-semibold">Loading Application...</div>
                <p className="text-gray-400 text-sm mt-2">Connecting to Firebase and fetching user data.</p>
            </div>
        );
    }

    if (error && !isDemoMode) { // Only show full error if not in demo mode
        return (
            <div className="flex flex-col items-center justify-center min-h-screen bg-gray-950 text-red-500 p-4">
                <XCircle className="h-16 w-16 mb-4" />
                <div className="text-2xl font-bold mb-4">Application Error</div>
                <div className="text-lg text-center leading-relaxed">{error}</div>
                <div className="text-sm mt-4 text-gray-400 text-center">Please ensure the necessary Firebase configurations are correctly provided by the environment, or try refreshing.</div>
            </div>
        );
    }

    const messageClasses = {
        info: 'bg-blue-500',
        success: 'bg-green-500',
        error: 'bg-red-500',
    };

    return (
        <div className="min-h-screen bg-gray-950 text-white font-inter p-4 sm:p-8">
            <header className="flex flex-col sm:flex-row justify-between items-center mb-10 py-4 border-b border-gray-800">
                <h1 className="text-4xl sm:text-5xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-500 mb-4 sm:mb-0 drop-shadow-lg">
                    Project Ideas Hub
                </h1>
                <div className="flex flex-col sm:flex-row items-center space-y-3 sm:space-y-0 sm:space-x-6">
                    <span className="text-gray-400 text-sm font-mono bg-gray-800 px-4 py-2 rounded-lg shadow-inner">
                        User: <span className="text-blue-300">{userId}</span>
                    </span>
                    <button
                        onClick={() => {
                            setSelectedProject(null);
                            handleEditClick(null); // Reset for new project
                            setShowForm(true);
                        }}
                        className="flex items-center px-7 py-3 bg-gradient-to-r from-green-500 to-teal-600 text-white rounded-lg shadow-lg hover:shadow-xl hover:from-green-600 hover:to-teal-700 transition-all duration-300 transform hover:-translate-y-1"
                    >
                        <PlusCircle className="h-5 w-5 mr-2" />
                        Add New Idea
                    </button>
                </div>
            </header>

            {appMessage && (
                <div className={`py-3 px-6 rounded-lg mb-6 text-center shadow-lg ${messageClasses[messageType] || messageClasses.info} animate-fade-in-down`}>
                    {appMessage}
                </div>
            )}

            {showForm && (
                <ProjectForm
                    project={projectToEdit}
                    onClose={resetForm}
                    onSave={handleSaveProject}
                />
            )}

            {selectedProject ? (
                <ProjectDetail
                    project={selectedProject}
                    onBack={() => setSelectedProject(null)}
                    onEdit={handleEditClick} // Pass the handler
                    onDelete={handleDeleteProject}
                />
            ) : (
                <main className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
                    {projects.length > 0 ? (
                        projects.map((project) => (
                            <ProjectCard
                                key={project.id}
                                project={project}
                                onSelectProject={setSelectedProject}
                            />
                        ))
                    ) : (
                        <div className="col-span-full text-center py-20 bg-gray-900 rounded-xl shadow-inner border border-gray-800 flex flex-col items-center justify-center">
                            <FileText className="h-20 w-20 text-gray-700 mb-6" />
                            <p className="text-gray-400 text-2xl font-medium mb-4">No project ideas yet!</p>
                            <p className="text-gray-500 text-lg">Click "Add New Idea" to start brainstorming with your team.</p>
                        </div>
                    )}
                </main>
            )}
            {/* General CSS for animations */}
            <style>{`
                @keyframes fadeInDown {
                    from { opacity: 0; transform: translateY(-20px); }
                    to { opacity: 1; transform: translateY(0); }
                }
                .animate-fade-in-down {
                    animation: fadeInDown 0.4s ease-out forwards;
                }
            `}</style>
        </div>
    );
};

// This is the root component that will be exported from your App.jsx
export default function App() {
    return (
        <FirebaseProvider>
            <ProjectIdeasHub />
        </FirebaseProvider>
    );
}
