
import React, { useState, useEffect, createContext, useContext } from "react";
import { initializeApp } from "firebase/app";
import { 
  getAuth, 
  signInAnonymously, 
  signInWithCustomToken, 
  onAuthStateChanged 
} from "firebase/auth";
import { 
  getFirestore, 
  collection, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc 
} from "firebase/firestore";
import { 
  getStorage, 
  ref, 
  uploadBytes, 
  getDownloadURL 
} from "firebase/storage";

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
} from "lucide-react";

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
        // __firebase_config is a mandatory global variable provided by the Canvas environment.
        if (typeof __firebase_config !== "undefined" && __firebase_config) {
          firebaseConfig = JSON.parse(__firebase_config);
        } else {
          throw new Error(
            "Firebase configuration (__firebase_config) is missing or empty. Cannot initialize Firebase.",
          );
        }

        if (Object.keys(firebaseConfig).length === 0) {
          throw new Error(
            "Firebase configuration is empty after parsing. Cannot initialize Firebase.",
          );
        }

        const app = initializeApp(firebaseConfig);
        const firestoreDb = getFirestore(app);
        const firebaseAuth = getAuth(app);
        const firebaseStorage = getStorage(app);

        setDb(firestoreDb);
        setAuth(firebaseAuth);
        setStorage(firebaseStorage);

        // __initial_auth_token is a mandatory global variable provided by the Canvas environment.
        const initialAuthToken =
          typeof __initial_auth_token !== "undefined"
            ? __initial_auth_token
            : null;
        if (initialAuthToken) {
          await signInWithCustomToken(firebaseAuth, initialAuthToken);
        } else {
          await signInAnonymously(firebaseAuth);
        }

        onAuthStateChanged(firebaseAuth, (user) => {
          if (user) {
            setUserId(user.uid);
          } else {
            setUserId(null);
          }
          setLoading(false);
        });
      } catch (err) {
        console.error("Firebase initialization error:", err);
        setError(
          `Failed to initialize application: ${
            err.message || "An unknown error occurred."
          }`,
        );
        setLoading(false);
      }
    };

    initializeFirebase();
  }, []);

  return (
    <FirebaseContext.Provider
      value={{ db, auth, storage, userId, loading, error }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

// Custom hook to use Firebase context
const useFirebase = () => useContext(FirebaseContext);

// Project Card Component
const ProjectCard = ({ project, onSelectProject }) => (
  <div
    className="bg-gray-800 p-6 rounded-xl shadow-lg hover:shadow-2xl hover:scale-105 transition-all duration-300 cursor-pointer flex flex-col items-start space-y-3 border border-gray-700 hover:border-blue-500"
    onClick={() => onSelectProject(project)}
  >
    <h3 className="text-2xl font-semibold text-blue-400 truncate w-full mb-2">
      {project.title}
    </h3>
    <p className="text-gray-300 text-base overflow-hidden text-ellipsis h-16 leading-relaxed">
      {project.description}
    </p>
    {project.pdfPath && (
      <span className="text-indigo-400 text-sm mt-3 flex items-center">
        <FileText className="h-4 w-4 mr-2" />
        PDF Available
      </span>
    )}
  </div>
);

// Project Detail View Component
const ProjectDetail = ({ project, onBack, onEdit, onDelete }) => {
  const { storage } = useFirebase();
  const [pdfContent, setPdfContent] = useState(null);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState(null);

  useEffect(() => {
    const fetchPdf = async () => {
      if (project && project.pdfPath && storage) {
        setLoadingPdf(true);
        setPdfError(null);
        try {
          const pdfRef = ref(storage, project.pdfPath);
          const url = await getDownloadURL(pdfRef);
          const response = await fetch(url);
          if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
          }
          const blob = await response.blob();
          const reader = new FileReader();
          reader.onload = (e) => {
            const base64 = e.target.result.split(",")[1];
            setPdfContent(base64);
          };
          reader.readAsDataURL(blob);
        } catch (error) {
          console.error("Error fetching PDF:", error);
          setPdfError("Failed to load PDF. It might be missing or corrupted.");
        } finally {
          setLoadingPdf(false);
        }
      } else {
        setPdfContent(null);
      }
    };
    fetchPdf();
  }, [project, storage]);

  if (!project) {
    return (
      <div className="p-8 text-center text-gray-400 flex flex-col items-center justify-center h-full">
        <FileText className="h-16 w-16 text-gray-600 mb-4" />
        <p className="text-xl">
          Select an idea from the list to view its details.
        </p>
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

      <h2 className="text-4xl font-extrabold text-white mb-6 leading-tight">
        {project.title}
      </h2>
      <p className="text-gray-300 text-lg mb-8 whitespace-pre-wrap leading-relaxed">
        {project.description}
      </p>

      {loadingPdf && (
        <div className="flex items-center justify-center p-8 bg-gray-800 rounded-lg">
          <Loader2 className="h-8 w-8 animate-spin text-blue-400 mr-3" />
          <p className="text-blue-400 text-lg">
            Loading associated document...
          </p>
        </div>
      )}
      {pdfError && (
        <p className="text-red-400 p-4 bg-red-900/30 rounded-lg">{pdfError}</p>
      )}
      {pdfContent && (
        <div className="mt-8 p-6 bg-gray-800 rounded-lg border border-gray-700 flex-grow flex flex-col">
          <h3 className="text-2xl font-semibold text-white mb-4 flex items-center">
            <FileText className="h-6 w-6 mr-3 text-indigo-400" />
            Associated Project Document
          </h3>
          <div className="w-full flex-grow">
            <iframe
              src={`data:application/pdf;base64,${pdfContent}`}
              className="w-full h-full border border-gray-700 rounded-md"
              title={`${project.title} PDF`}
            >
              <p className="text-gray-400">
                Your browser does not support iframes. Please download the PDF.
              </p>
              <a
                href={project.pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-400 hover:underline"
              >
                Download PDF
              </a>
            </iframe>
          </div>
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
  const [title, setTitle] = useState(project ? project.title : "");
  const [description, setDescription] = useState(
    project ? project.description : "",
  );
  const [pdfFile, setPdfFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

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
        <h2 className="text-3xl font-bold text-white mb-6 text-center">
          {project ? "Edit Project Idea" : "Add New Project Idea"}
        </h2>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label
              htmlFor="title"
              className="block text-gray-200 text-base font-semibold mb-2"
            >
              Project Title
            </label>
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
            <label
              htmlFor="description"
              className="block text-gray-200 text-base font-semibold mb-2"
            >
              Description
            </label>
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
            <label
              htmlFor="pdf"
              className="block text-gray-200 text-base font-semibold mb-2"
            >
              Upload PDF (Optional)
            </label>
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
            />
            {project?.pdfPath && !pdfFile && (
              <p className="text-gray-400 text-sm mt-2 flex items-center">
                <FileText className="h-4 w-4 mr-1" /> Current PDF:{" "}
                <span className="font-medium ml-1">
                  {project.pdfPath.split("/").pop()}
                </span>
              </p>
            )}
            {pdfFile && (
              <p className="text-gray-400 text-sm mt-2 flex items-center">
                <UploadCloud className="h-4 w-4 mr-1" /> New PDF selected:{" "}
                <span className="font-medium ml-1">{pdfFile.name}</span>
              </p>
            )}
          </div>
          {error && (
            <p className="text-red-400 text-sm bg-red-900/30 p-3 rounded-lg flex items-center">
              <XCircle className="h-5 w-5 mr-2" />
              {error}
            </p>
          )}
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
              disabled={loading}
            >
              {loading ? (
                <Loader2 className="h-5 w-5 mr-2 animate-spin" />
              ) : (
                <Save className="h-5 w-5 mr-2" />
              )}
              {loading ? "Saving..." : "Save Idea"}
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

// Main App Component
const App = () => {
  const { db, storage, userId, loading, error } = useFirebase();
  const appId = typeof __app_id !== "undefined" ? __app_id : "default-app-id";

  const [projects, setProjects] = useState([]);
  const [selectedProject, setSelectedProject] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [projectToEdit, setProjectToEdit] = useState(null);
  const [appMessage, setAppMessage] = useState(""); // For user feedback
  const [messageType, setMessageType] = useState("info"); // 'info', 'success', 'error'

  // Function to display messages to the user
  const displayMessage = (message, type = "info") => {
    setAppMessage(message);
    setMessageType(type);
    setTimeout(() => setAppMessage(""), 5000); // Clear message after 5 seconds
  };

  // Firestore collection path for public data
  const getProjectsCollectionRef = () => {
    if (!db) return null;
    return collection(db, `artifacts/${appId}/public/data/graduation_projects`);
  };

  // Effect to fetch projects in real-time
  useEffect(() => {
    if (!db || loading) return;

    const projectsRef = getProjectsCollectionRef();
    if (!projectsRef) {
      displayMessage("Firestore collection reference not available.", "error");
      return;
    }

    const unsubscribe = onSnapshot(
      projectsRef,
      (snapshot) => {
        const projectsData = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));
        setProjects(projectsData);
        displayMessage("Projects loaded successfully.", "success");
      },
      (err) => {
        console.error("Error fetching projects:", err);
        displayMessage(
          "Failed to load projects. Please refresh or check Firebase rules.",
          "error",
        );
      },
    );

    return () => unsubscribe();
  }, [db, loading, appId]);

  const handleSaveProject = async ({ id, title, description, pdfFile }) => {
    const projectsRef = getProjectsCollectionRef();
    if (!projectsRef || !storage || !userId) {
      throw new Error("Application services not ready. Please try again.");
    }

    let pdfPath = null;
    if (pdfFile) {
      try {
        const storageRef = ref(
          storage,
          `project_pdfs/${userId}/${Date.now()}_${pdfFile.name}`,
        );
        await uploadBytes(storageRef, pdfFile);
        pdfPath = storageRef.fullPath;
      } catch (pdfUploadError) {
        console.error("Error uploading PDF:", pdfUploadError);
        throw new Error("Failed to upload PDF. Please try again.");
      }
    }

    const projectData = {
      title,
      description,
      ...(pdfPath ? { pdfPath } : {}),
      updatedAt: new Date(),
    };

    try {
      if (id) {
        const projectDocRef = doc(
          db,
          `artifacts/${appId}/public/data/graduation_projects`,
          id,
        );
        await updateDoc(projectDocRef, projectData);
        displayMessage("Project updated successfully!", "success");
      } else {
        await addDoc(projectsRef, {
          ...projectData,
          createdAt: new Date(),
          createdBy: userId,
        });
        displayMessage("Project added successfully!", "success");
      }
    } catch (saveError) {
      console.error("Error saving project data to Firestore:", saveError);
      throw new Error("Failed to save project data. " + saveError.message);
    }
  };

  const handleDeleteProject = async (projectId) => {
    if (!db) return;

    const isConfirmed = window.confirm(
      "Are you sure you want to delete this project idea? This action cannot be undone.",
    );
    if (!isConfirmed) {
      return;
    }

    try {
      const projectDocRef = doc(
        db,
        `artifacts/${appId}/public/data/graduation_projects`,
        projectId,
      );
      await deleteDoc(projectDocRef);
      setSelectedProject(null);
      displayMessage("Project deleted successfully!", "success");
    } catch (err) {
      console.error("Error deleting project:", err);
      displayMessage("Failed to delete project. Please try again.", "error");
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-gray-950 text-white">
        <Loader2 className="h-16 w-16 animate-spin text-blue-500 mb-4" />
        <div className="text-2xl font-semibold">Loading Application...</div>
        <p className="text-gray-400 text-sm mt-2">
          Connecting to Firebase and fetching user data.
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-gray-950 text-red-500 p-4">
        <XCircle className="h-16 w-16 mb-4" />
        <div className="text-2xl font-bold mb-4">Application Error</div>
        <div className="text-lg text-center leading-relaxed">{error}</div>
        <div className="text-sm mt-4 text-gray-400 text-center">
          Please ensure the necessary Firebase configurations are correctly
          provided by the environment, or try refreshing.
        </div>
      </div>
    );
  }

  const messageClasses = {
    info: "bg-blue-500",
    success: "bg-green-500",
    error: "bg-red-500",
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
              setProjectToEdit(null);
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
        <div
          className={`py-3 px-6 rounded-lg mb-6 text-center shadow-lg ${
            messageClasses[messageType] || messageClasses.info
          } animate-fade-in-down`}
        >
          {appMessage}
        </div>
      )}

      {showForm && (
        <ProjectForm
          project={projectToEdit}
          onClose={() => setShowForm(false)}
          onSave={handleSaveProject}
        />
      )}

      {selectedProject ? (
        <ProjectDetail
          project={selectedProject}
          onBack={() => setSelectedProject(null)}
          onEdit={(project) => {
            setProjectToEdit(project);
            setShowForm(true);
          }}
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
              <p className="text-gray-400 text-2xl font-medium mb-4">
                No project ideas yet!
              </p>
              <p className="text-gray-500 text-lg">
                Click "Add New Idea" to start brainstorming with your team.
              </p>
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

export default function Root() {
  return (
    <FirebaseProvider>
      <App />
    </FirebaseProvider>
  );
}
