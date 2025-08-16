
import React, { useState, useEffect, createContext, useContext } from 'react';
import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  signInAnonymously, 
  signInWithCustomToken, 
  onAuthStateChanged 
} from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc 
} from 'firebase/firestore';
import { 
  getStorage, 
  ref, 
  uploadBytes, 
  getDownloadURL 
} from 'firebase/storage';
import './App.css';

// Import icons from lucide-react for a professional look
import {
  PlusCircle,
  FileText,
  ArrowLeft,
  Edit,
  Trash2,
  Save,
  XCircle,
  UploadCloud,
  Loader2,
} from 'lucide-react';

// Context for Firebase services and user information
const FirebaseContext = createContext(null);

// Firebase Provider component to initialize Firebase and manage auth state
const FirebaseProvider = ({ children }) => {
  const [db, setDb] = useState(null);
  const [auth, setAuth] = useState(null);
  const [storage, setStorage] = useState(null);
  const [userId, setUserId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const initializeFirebase = async () => {
      try {
        let firebaseConfig = {};
        
        // For development, use a demo config if Firebase config is not available
        if (typeof __firebase_config !== 'undefined' && __firebase_config) {
          firebaseConfig = JSON.parse(__firebase_config);
        } else {
          // Demo configuration for development
          console.log('Using demo mode - Firebase features will be limited');
          setDb('demo');
          setAuth('demo');
          setStorage('demo');
          setUserId('demo-user');
          setLoading(false);
          return;
        }

        if (Object.keys(firebaseConfig).length === 0) {
          throw new Error('Firebase configuration is empty after parsing');
        }

        const app = initializeApp(firebaseConfig);
        const authInstance = getAuth(app);
        const dbInstance = getFirestore(app);
        const storageInstance = getStorage(app);

        setAuth(authInstance);
        setDb(dbInstance);
        setStorage(storageInstance);

        // Handle authentication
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
        });

      } catch (err) {
        console.error('Firebase initialization error:', err);
        setError(err.message);
      } finally {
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
    className="bg-gray-800 border border-gray-700 rounded-lg p-6 cursor-pointer hover:bg-gray-750 transition-all duration-200 hover:border-blue-500"
    onClick={() => onSelectProject(project)}
  >
    <div className="flex items-center justify-between mb-3">
      <h3 className="text-lg font-semibold text-white truncate">
        {project.name}
      </h3>
      <FileText className="h-5 w-5 text-blue-400 flex-shrink-0" />
    </div>
    <p className="text-gray-400 text-sm line-clamp-3 mb-3">
      {project.description}
    </p>
    <div className="flex items-center justify-between text-xs text-gray-500">
      <span>
        {project.createdAt ? new Date(project.createdAt.toDate()).toLocaleDateString() : 'No date'}
      </span>
      {project.pdfUrl && (
        <span className="text-green-400">PDF attached</span>
      )}
    </div>
  </div>
);

// Main App Component
const ProjectIdeasHub = () => {
  const { db, userId, loading, error } = useFirebase();
  const [projects, setProjects] = useState([]);
  const [selectedProject, setSelectedProject] = useState(null);
  const [isAddingProject, setIsAddingProject] = useState(false);
  const [isEditingProject, setIsEditingProject] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [projectDescription, setProjectDescription] = useState('');
  const [pdfFile, setPdfFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);

  // Load projects from Firestore or demo data
  useEffect(() => {
    if (loading || !userId) return;

    if (db === 'demo') {
      // Demo data for development
      setProjects([
        {
          id: '1',
          name: 'AI-Powered Task Manager',
          description: 'A smart task management app that uses AI to prioritize tasks and suggest optimal work schedules.',
          createdAt: { toDate: () => new Date('2024-01-15') },
          pdfUrl: null
        },
        {
          id: '2',
          name: 'Sustainable Food Tracker',
          description: 'An app that helps users track their food consumption and suggests more sustainable alternatives.',
          createdAt: { toDate: () => new Date('2024-01-10') },
          pdfUrl: 'demo-pdf-url'
        },
        {
          id: '3',
          name: 'Virtual Study Groups',
          description: 'A platform for students to form virtual study groups and collaborate on projects remotely.',
          createdAt: { toDate: () => new Date('2024-01-05') },
          pdfUrl: null
        }
      ]);
      return;
    }

    const unsubscribe = onSnapshot(
      collection(db, 'projects'),
      (snapshot) => {
        const projectsData = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
        }));
        setProjects(projectsData);
      },
      (error) => {
        console.error('Error fetching projects:', error);
      }
    );

    return () => unsubscribe();
  }, [db, userId, loading]);

  const handleAddProject = async () => {
    if (!projectName.trim() || !projectDescription.trim()) return;

    try {
      setIsUploading(true);
      let pdfUrl = null;

      if (pdfFile && db !== 'demo') {
        const storageRef = ref(storage, `pdfs/${userId}/${Date.now()}_${pdfFile.name}`);
        const snapshot = await uploadBytes(storageRef, pdfFile);
        pdfUrl = await getDownloadURL(snapshot.ref);
      }

      const newProject = {
        name: projectName,
        description: projectDescription,
        pdfUrl,
        createdAt: new Date(),
        userId,
      };

      if (db === 'demo') {
        // For demo mode
        const demoProject = {
          ...newProject,
          id: Date.now().toString(),
          createdAt: { toDate: () => new Date() }
        };
        setProjects(prev => [demoProject, ...prev]);
      } else {
        await addDoc(collection(db, 'projects'), newProject);
      }

      setProjectName('');
      setProjectDescription('');
      setPdfFile(null);
      setIsAddingProject(false);
    } catch (error) {
      console.error('Error adding project:', error);
    } finally {
      setIsUploading(false);
    }
  };

  const handleEditProject = async () => {
    if (!selectedProject || !projectName.trim() || !projectDescription.trim()) return;

    try {
      setIsUploading(true);
      let pdfUrl = selectedProject.pdfUrl;

      if (pdfFile && db !== 'demo') {
        const storageRef = ref(storage, `pdfs/${userId}/${Date.now()}_${pdfFile.name}`);
        const snapshot = await uploadBytes(storageRef, pdfFile);
        pdfUrl = await getDownloadURL(snapshot.ref);
      }

      const updatedProject = {
        name: projectName,
        description: projectDescription,
        pdfUrl,
        updatedAt: new Date(),
      };

      if (db === 'demo') {
        setProjects(prev => 
          prev.map(p => 
            p.id === selectedProject.id 
              ? { ...p, ...updatedProject }
              : p
          )
        );
        setSelectedProject({ ...selectedProject, ...updatedProject });
      } else {
        await updateDoc(doc(db, 'projects', selectedProject.id), updatedProject);
      }

      setIsEditingProject(false);
      setPdfFile(null);
    } catch (error) {
      console.error('Error updating project:', error);
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteProject = async () => {
    if (!selectedProject) return;

    try {
      if (db === 'demo') {
        setProjects(prev => prev.filter(p => p.id !== selectedProject.id));
      } else {
        await deleteDoc(doc(db, 'projects', selectedProject.id));
      }
      setSelectedProject(null);
    } catch (error) {
      console.error('Error deleting project:', error);
    }
  };

  const resetForm = () => {
    setProjectName('');
    setProjectDescription('');
    setPdfFile(null);
    setIsAddingProject(false);
    setIsEditingProject(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <Loader2 className="h-8 w-8 text-blue-500 animate-spin" />
        <span className="ml-2 text-white">Loading...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="bg-red-900 border border-red-700 rounded-lg p-6 max-w-md">
          <h2 className="text-red-100 font-semibold mb-2">Error</h2>
          <p className="text-red-200 text-sm">{error}</p>
          <p className="text-red-300 text-xs mt-2">Running in demo mode instead.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900">
      <div className="container mx-auto px-4 py-8">
        <header className="text-center mb-12">
          <h1 className="text-4xl font-bold text-white mb-4">
            Project Ideas Hub
          </h1>
          <p className="text-gray-400 text-lg max-w-2xl mx-auto">
            Capture, organize, and develop your innovative project ideas. 
            Upload PDFs with detailed specifications and keep track of your creative journey.
          </p>
        </header>

        {!selectedProject && !isAddingProject ? (
          <div>
            <div className="flex justify-between items-center mb-8">
              <h2 className="text-2xl font-semibold text-white">
                Your Projects ({projects.length})
              </h2>
              <button
                onClick={() => setIsAddingProject(true)}
                className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 transition-colors"
              >
                <PlusCircle className="h-5 w-5" />
                Add New Project
              </button>
            </div>

            {projects.length === 0 ? (
              <div className="text-center py-16">
                <FileText className="h-16 w-16 text-gray-600 mx-auto mb-4" />
                <h3 className="text-xl font-semibold text-gray-400 mb-2">
                  No projects yet
                </h3>
                <p className="text-gray-500 mb-6">
                  Start by adding your first project idea!
                </p>
                <button
                  onClick={() => setIsAddingProject(true)}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-lg inline-flex items-center gap-2 transition-colors"
                >
                  <PlusCircle className="h-5 w-5" />
                  Add Your First Project
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {projects.map((project) => (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    onSelectProject={setSelectedProject}
                  />
                ))}
              </div>
            )}
          </div>
        ) : isAddingProject || isEditingProject ? (
          <div className="max-w-2xl mx-auto">
            <div className="flex items-center mb-6">
              <button
                onClick={resetForm}
                className="text-gray-400 hover:text-white mr-4"
              >
                <ArrowLeft className="h-6 w-6" />
              </button>
              <h2 className="text-2xl font-semibold text-white">
                {isAddingProject ? 'Add New Project' : 'Edit Project'}
              </h2>
            </div>

            <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    Project Name
                  </label>
                  <input
                    type="text"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-md text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Enter project name"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    Description
                  </label>
                  <textarea
                    value={projectDescription}
                    onChange={(e) => setProjectDescription(e.target.value)}
                    rows={6}
                    className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-md text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Describe your project idea in detail"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    PDF Document (Optional)
                  </label>
                  <div className="border-2 border-dashed border-gray-600 rounded-lg p-4 hover:border-gray-500 transition-colors">
                    <input
                      type="file"
                      accept=".pdf"
                      onChange={(e) => setPdfFile(e.target.files[0])}
                      className="hidden"
                      id="pdf-upload"
                    />
                    <label
                      htmlFor="pdf-upload"
                      className="cursor-pointer flex flex-col items-center justify-center text-gray-400 hover:text-gray-300"
                    >
                      <UploadCloud className="h-8 w-8 mb-2" />
                      <span className="text-sm">
                        {pdfFile ? pdfFile.name : 'Click to upload a PDF'}
                      </span>
                    </label>
                  </div>
                </div>

                <div className="flex gap-4 pt-4">
                  <button
                    onClick={isAddingProject ? handleAddProject : handleEditProject}
                    disabled={isUploading || !projectName.trim() || !projectDescription.trim()}
                    className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 text-white px-4 py-2 rounded-lg flex items-center justify-center gap-2 transition-colors"
                  >
                    {isUploading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {isAddingProject ? 'Adding...' : 'Updating...'}
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4" />
                        {isAddingProject ? 'Add Project' : 'Update Project'}
                      </>
                    )}
                  </button>
                  <button
                    onClick={resetForm}
                    className="px-4 py-2 border border-gray-600 text-gray-300 rounded-lg hover:bg-gray-700 transition-colors flex items-center gap-2"
                  >
                    <XCircle className="h-4 w-4" />
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="max-w-4xl mx-auto">
            <div className="flex items-center justify-between mb-6">
              <button
                onClick={() => setSelectedProject(null)}
                className="text-gray-400 hover:text-white flex items-center gap-2"
              >
                <ArrowLeft className="h-5 w-5" />
                Back to Projects
              </button>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    setProjectName(selectedProject.name);
                    setProjectDescription(selectedProject.description);
                    setIsEditingProject(true);
                  }}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 transition-colors"
                >
                  <Edit className="h-4 w-4" />
                  Edit
                </button>
                <button
                  onClick={handleDeleteProject}
                  className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 transition-colors"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete
                </button>
              </div>
            </div>

            <div className="bg-gray-800 border border-gray-700 rounded-lg p-8">
              <h1 className="text-3xl font-bold text-white mb-4">
                {selectedProject.name}
              </h1>
              
              <div className="flex items-center gap-4 text-sm text-gray-400 mb-6">
                <span>
                  Created: {selectedProject.createdAt ? 
                    new Date(selectedProject.createdAt.toDate()).toLocaleDateString() : 
                    'No date'}
                </span>
                {selectedProject.pdfUrl && (
                  <span className="text-green-400">PDF attached</span>
                )}
              </div>

              <div className="prose prose-invert max-w-none">
                <p className="text-gray-300 text-lg leading-relaxed whitespace-pre-wrap">
                  {selectedProject.description}
                </p>
              </div>

              {selectedProject.pdfUrl && selectedProject.pdfUrl !== 'demo-pdf-url' && (
                <div className="mt-8 pt-8 border-t border-gray-700">
                  <h3 className="text-lg font-semibold text-white mb-4">
                    Attached Document
                  </h3>
                  <a
                    href={selectedProject.pdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-blue-400 hover:text-blue-300 transition-colors"
                  >
                    <FileText className="h-5 w-5" />
                    View PDF Document
                  </a>
                </div>
              )}
              
              {selectedProject.pdfUrl === 'demo-pdf-url' && (
                <div className="mt-8 pt-8 border-t border-gray-700">
                  <h3 className="text-lg font-semibold text-white mb-4">
                    Attached Document
                  </h3>
                  <div className="inline-flex items-center gap-2 text-gray-500">
                    <FileText className="h-5 w-5" />
                    Demo PDF (not available in demo mode)
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// Main App Component
export default function App() {
  return (
    <FirebaseProvider>
      <ProjectIdeasHub />
    </FirebaseProvider>
  );
}
