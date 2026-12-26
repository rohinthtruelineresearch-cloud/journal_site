"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import Loader from "@/components/Loader";
import InstitutionCombobox from "@/components/InstitutionCombobox";

// Same limits as the API (POST /api/articles and /api/merge-preview)
const MAX_FILE_MB = 15;
const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;
const DOCUMENT_EXTENSIONS = [".pdf", ".doc", ".docx"];
const PHONE_MIN_DIGITS = 7;
const PHONE_MAX_DIGITS = 15;
const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-zA-Z]{2,}$/;

const isValidEmail = (email) => EMAIL_RE.test(String(email || "").trim());
const normEmail = (email) => String(email || "").trim().toLowerCase();
const normName = (name) => String(name || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const digitsOnly = (value) => String(value || "").replace(/\D/g, "");
const hasDocumentExtension = (name) => DOCUMENT_EXTENSIONS.some((ext) => String(name || "").toLowerCase().endsWith(ext));
const firstDuplicate = (values) => {
  const seen = new Set();
  for (const v of values) {
    if (!v) continue;
    if (seen.has(v)) return v;
    seen.add(v);
  }
  return null;
};

const PAPER_TYPES = [
  { id: "regular", label: "Regular Full Paper Submission", description: "" },
  { id: "research_note", label: "Research Note/Short Paper", description: "" },
  { id: "tutorial", label: "Tutorial Survey", description: "" },
];

const FILE_DESIGNATIONS = [
  "Main Document (PDF)",
  "Main Document (Word)",
  "Supplementary File",
  "Cover Letter",
  "Author Response Letter",
  "Figures",
  "Tables",
  "Data Files",
];

const STEPS = [
  { id: 1, label: "Type, Title, & Abstract" },
  { id: 2, label: "File Upload" },
  { id: 3, label: "Attributes" },
  { id: 4, label: "Authors & Institutions" },
  { id: 5, label: "Reviewers & Editors" },
  { id: 6, label: "Details & Comments" },
  { id: 7, label: "Review & Submit" },
];

export default function SubmitPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [currentStep, setCurrentStep] = useState(1);
  const [completedSteps, setCompletedSteps] = useState([]);
  
  // Step 1: Type, Title, Abstract
  const [paperType, setPaperType] = useState("regular");
  const [title, setTitle] = useState("");
  const [abstract, setAbstract] = useState("");
  
  // Step 2: Files
  const [files, setFiles] = useState([]);
  
  // Step 3: Keywords
  const [keywords, setKeywords] = useState([]);
  const [keywordInput, setKeywordInput] = useState("");
  
  // Step 4: Authors
  const [authors, setAuthors] = useState([{
    order: 1,
    firstName: "",
    lastName: "",
    email: "",
    orcid: "",
    institution: "",
    city: "",
    country: "",
    isCorresponding: true,
    authorRole: "First Author", // Added for author classification
  }]);
  
  // Step 5: Reviewers
  const [suggestedReviewers, setSuggestedReviewers] = useState([]);
  const [opposedReviewers, setOpposedReviewers] = useState([]);
  
  // Step 6: Details & Comments
  const [coverLetterText, setCoverLetterText] = useState("");
  const [coverLetterFile, setCoverLetterFile] = useState(null);
  const [hasFunding, setHasFunding] = useState(false);
  const [funders, setFunders] = useState([]);
  const [wasConferenceAccepted, setWasConferenceAccepted] = useState(false);
  const [conferenceName, setConferenceName] = useState("");
  const [hasSupplementaryMaterials, setHasSupplementaryMaterials] = useState(false);
  const [confirmPlagiarismPolicy, setConfirmPlagiarismPolicy] = useState(false);
  const [confirmPaperAccuracy, setConfirmPaperAccuracy] = useState(false);
  const [wantsReviewerRole, setWantsReviewerRole] = useState(false);
  
  // Step 7: Preview state
  const [previewLoading, setPreviewLoading] = useState(false);
  const [hasViewedProof, setHasViewedProof] = useState(false);

  // Ensure user is logged in before accessing this page
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Please login or register to start a submission.");
      router.push("/login?from=/submit");
    }
  }, [router]);

  // Reset hasViewedProof when entering Step 7 (ensures user must view proof each time)
  useEffect(() => {
    if (currentStep === 7) {
      setHasViewedProof(false);
    }
  }, [currentStep]);

  const wordCount = (text) => text.trim().split(/\s+/).filter(Boolean).length;

  // Returns an error message for a step, or "" when the step is complete.
  // The API repeats these checks (see journal_site_server/utils/submissionValidation.js).
  const stepError = (step) => {
    switch (step) {
      case 1:
        if (!title.trim()) return "Please enter a title";
        if (wordCount(title) > 25) return "Title should not exceed 25 words";
        if (!abstract.trim()) return "Please enter an abstract";
        return "";
      case 2: {
        const mainDoc = files.find(f => f.designation === "Main Document (PDF)" || f.designation === "Main Document (Word)");
        if (!mainDoc) return "Please upload the main document (PDF or Word) and choose its designation";
        const tooBig = files.find(f => f.file && f.file.size > MAX_FILE_BYTES);
        if (tooBig) return `"${tooBig.name}" is larger than ${MAX_FILE_MB} MB`;
        const wrongType = files.find(f => !hasDocumentExtension(f.name));
        if (wrongType) return `"${wrongType.name}" is not a PDF, DOC or DOCX file`;
        return "";
      }
      case 3:
        if (keywords.length < 2) return "Please add at least 2 keywords";
        return "";
      case 4: {
        if (authors.length === 0) return "Please add at least one author";
        for (const [i, a] of authors.entries()) {
          if (!a.firstName.trim() || !a.lastName.trim() || !a.email.trim() || !a.institution.trim()) {
            return `Please complete all required fields for Author ${i + 1}`;
          }
          if (!isValidEmail(a.email)) return `Author ${i + 1}: please enter a valid email`;
        }
        if (firstDuplicate(authors.map(a => normEmail(a.email)))) return "Two authors have the same email address";
        return "";
      }
      case 5: {
        if (suggestedReviewers.length < 2) return "Please suggest at least 2 reviewers";
        const authorEmails = new Set(authors.map(a => normEmail(a.email)).filter(Boolean));
        for (const [i, r] of suggestedReviewers.entries()) {
          const n = `Suggested reviewer ${i + 1}`;
          if (!r.name.trim() || !r.designation.trim() || !r.department.trim() || !r.expertise.trim() || !r.country.trim() || !r.email.trim() || !r.phone) {
            return `${n}: please complete all required details`;
          }
          // Either a university or an affiliation/institution is enough
          if (!r.university.trim() && !r.institution.trim()) return `${n}: enter a university or an affiliation/institution`;
          if (!isValidEmail(r.email)) return `${n}: please enter a valid email`;
          const digits = digitsOnly(r.phone);
          if (digits.length < PHONE_MIN_DIGITS || digits.length > PHONE_MAX_DIGITS) {
            return `${n}: phone number must be ${PHONE_MIN_DIGITS}-${PHONE_MAX_DIGITS} digits`;
          }
          if (authorEmails.has(normEmail(r.email))) return `${n}: an author of this paper cannot be a suggested reviewer`;
        }
        if (firstDuplicate(suggestedReviewers.map(r => normName(r.name)))) return "Two suggested reviewers have the same name. Please suggest different people.";
        if (firstDuplicate(suggestedReviewers.map(r => normEmail(r.email)))) return "Two suggested reviewers have the same email address";
        if (firstDuplicate(suggestedReviewers.map(r => digitsOnly(r.phone)))) return "Two suggested reviewers have the same phone number";

        const opposed = opposedReviewers.filter(r => r.name.trim() || r.email.trim() || r.institution.trim());
        for (const [i, r] of opposed.entries()) {
          if (!r.name.trim()) return `Opposed reviewer ${i + 1}: please enter a name (or remove the row)`;
          if (r.email.trim() && !isValidEmail(r.email)) return `Opposed reviewer ${i + 1}: please enter a valid email`;
        }
        const opposedEmails = new Set(opposed.map(r => normEmail(r.email)).filter(Boolean));
        const opposedNames = new Set(opposed.map(r => normName(r.name)).filter(Boolean));
        const clash = suggestedReviewers.findIndex(r => opposedEmails.has(normEmail(r.email)) || opposedNames.has(normName(r.name)));
        if (clash >= 0) return `Suggested reviewer ${clash + 1} is also listed as an opposed reviewer`;
        return "";
      }
      case 6:
        if (coverLetterFile && coverLetterFile.size > MAX_FILE_BYTES) return `The cover letter file is larger than ${MAX_FILE_MB} MB`;
        if (coverLetterFile && !hasDocumentExtension(coverLetterFile.name)) return "The cover letter must be a PDF, DOC or DOCX file";
        if (!confirmPlagiarismPolicy) return "Please confirm the plagiarism policy";
        if (!confirmPaperAccuracy) return "Please confirm the accuracy of paper information";
        return "";
      case 7:
        if (!hasViewedProof) return "Please view the PDF proof before submitting";
        return "";
      default:
        return "";
    }
  };

  const validateStep = (step) => {
    const error = stepError(step);
    if (error) toast.error(error);
    return !error;
  };

  const goToStep = (step) => {
    if (step < currentStep) {
      setCurrentStep(step);
    } else if (step === currentStep + 1) {
      if (validateStep(currentStep)) {
        if (!completedSteps.includes(currentStep)) {
          setCompletedSteps([...completedSteps, currentStep]);
        }
        setCurrentStep(step);
      }
    }
  };

  const handleSaveAndContinue = () => {
    if (validateStep(currentStep)) {
      if (!completedSteps.includes(currentStep)) {
        setCompletedSteps([...completedSteps, currentStep]);
      }
      if (currentStep < 7) {
        setCurrentStep(currentStep + 1);
      }
    }
  };

  const handleSave = () => {
    toast.success("Progress saved!");
  };

  const handleFileUpload = (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = ""; // allow choosing the same file again after removing it
    const accepted = picked.filter((file) => {
      if (!hasDocumentExtension(file.name)) {
        toast.error(`"${file.name}" is not a PDF, DOC or DOCX file`);
        return false;
      }
      if (file.size > MAX_FILE_BYTES) {
        toast.error(`"${file.name}" is larger than ${MAX_FILE_MB} MB`);
        return false;
      }
      return true;
    });
    const newFiles = accepted.map((file, idx) => ({
      id: Date.now() + idx,
      file,
      name: file.name,
      size: (file.size / 1024).toFixed(1) + " KB",
      designation: "",
      uploadDate: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    }));
    setFiles([...files, ...newFiles]);
  };

  const updateFileDesignation = (id, designation) => {
    setFiles(files.map(f => f.id === id ? { ...f, designation } : f));
  };

  const removeFile = (id) => {
    setFiles(files.filter(f => f.id !== id));
  };

  const addKeyword = () => {
    if (keywordInput.trim() && keywords.length < 6) {
      setKeywords([...keywords, keywordInput.trim()]);
      setKeywordInput("");
    } else if (keywords.length >= 6) {
      toast.error("Maximum 6 keywords allowed");
    }
  };

  const removeKeyword = (idx) => {
    setKeywords(keywords.filter((_, i) => i !== idx));
  };

  const addAuthor = () => {
    const orderNum = authors.length + 1;
    const roleMap = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'];
    const authorRole = orderNum <= roleMap.length ? `${roleMap[orderNum - 1]} Author` : `Author ${orderNum}`;
    
    setAuthors([...authors, {
      order: orderNum,
      firstName: "",
      lastName: "",
      email: "",
      orcid: "",
      institution: "",
      city: "",
      country: "",
      isCorresponding: false,
      authorRole: authorRole, // Auto-set role based on order
    }]);
  };

  const updateAuthor = (idx, field, value) => {
    setAuthors(prev => prev.map((a, i) => (i === idx ? { ...a, [field]: value } : a)));
  };

  const removeAuthor = (idx) => {
    if (authors.length > 1) {
      const roleMap = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'];
      const updated = authors.filter((_, i) => i !== idx).map((a, i) => ({
        ...a,
        order: i + 1,
        authorRole: (i + 1) <= roleMap.length ? `${roleMap[i]} Author` : `Author ${i + 1}`,
      }));
      setAuthors(updated);
    }
  };

  const moveAuthor = (idx, direction) => {
    if ((direction === -1 && idx === 0) || (direction === 1 && idx === authors.length - 1)) return;
    const roleMap = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'];
    const updated = [...authors];
    const temp = updated[idx];
    updated[idx] = updated[idx + direction];
    updated[idx + direction] = temp;
    updated.forEach((a, i) => {
      a.order = i + 1;
      a.authorRole = (i + 1) <= roleMap.length ? `${roleMap[i]} Author` : `Author ${i + 1}`;
    });
    setAuthors(updated);
  };

  const handleSubmit = async () => {
    // Re-check every step: earlier answers may have been edited since
    for (let step = 1; step <= 7; step++) {
      if (!validateStep(step)) {
        if (step < 7) setCurrentStep(step);
        return;
      }
    }

    setLoading(true);
    const formData = new FormData();
    
    formData.append("paperType", paperType);
    formData.append("title", title);
    formData.append("abstract", abstract);
    formData.append("keywords", JSON.stringify(keywords));
    formData.append("authors", JSON.stringify(authors));
    formData.append("suggestedReviewers", JSON.stringify(suggestedReviewers));
    formData.append("opposedReviewers", JSON.stringify(opposedReviewers));
    formData.append("hasFunding", hasFunding);
    formData.append("funders", JSON.stringify(funders));
    formData.append("wasConferenceAccepted", wasConferenceAccepted);
    formData.append("conferenceName", conferenceName);
    formData.append("wantsReviewerRole", wantsReviewerRole);
    // A typed cover letter is sent as text; an uploaded one as a file
    formData.append("coverLetterText", coverLetterText.trim());
    
    // Find the main manuscript file (Main Document PDF or Word)
    const manuscriptFile = files.find(f => f.designation === "Main Document (PDF)" || f.designation === "Main Document (Word)") || files[0];
    if (manuscriptFile && manuscriptFile.file) {
      formData.append("manuscript", manuscriptFile.file);
    }
    
    if (coverLetterFile) {
      formData.append("coverLetter", coverLetterFile);
    }

    try {
      const token = localStorage.getItem("token");
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/articles`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        credentials: "include",
        body: formData,
      });

      if (res.status === 401) {
        toast.error("Please log in to submit a paper.");
        router.push("/login?from=/submit");
        return;
      }

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.message || "Submission failed");
      }

      toast.success("Manuscript submitted successfully!");
      setTimeout(() => router.push("/author"), 2000);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-emerald-50/30">
      {loading && <Loader overlay={true} type={currentStep === 7 ? "submission" : "default"} />}
      
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="flex gap-8">
          {/* Sidebar */}
          <Sidebar steps={STEPS} currentStep={currentStep} completedSteps={completedSteps} goToStep={goToStep} />
          
          {/* Main Content */}
          <div className="flex-1">
            <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
              {/* Step Header */}
              <div className="bg-gradient-to-r from-emerald-600 to-emerald-700 px-8 py-5">
                <h1 className="text-2xl font-bold text-white">
                  Step {currentStep}: {STEPS[currentStep - 1].label}
                </h1>
              </div>
              
              {/* Step Content */}
              <div className="p-8">
                {currentStep === 1 && (
                  <Step1
                    paperType={paperType} setPaperType={setPaperType}
                    title={title} setTitle={setTitle}
                    abstract={abstract} setAbstract={setAbstract}
                    wordCount={wordCount}
                  />
                )}
                {currentStep === 2 && (
                  <Step2
                    files={files} handleFileUpload={handleFileUpload}
                    updateFileDesignation={updateFileDesignation}
                    removeFile={removeFile}
                  />
                )}
                {currentStep === 3 && (
                  <Step3
                    keywords={keywords} keywordInput={keywordInput}
                    setKeywordInput={setKeywordInput}
                    addKeyword={addKeyword} removeKeyword={removeKeyword}
                  />
                )}
                {currentStep === 4 && (
                  <Step4
                    authors={authors} addAuthor={addAuthor}
                    updateAuthor={updateAuthor} removeAuthor={removeAuthor}
                    moveAuthor={moveAuthor}
                  />
                )}
                {currentStep === 5 && (
                  <Step5
                    suggestedReviewers={suggestedReviewers}
                    setSuggestedReviewers={setSuggestedReviewers}
                    opposedReviewers={opposedReviewers}
                    setOpposedReviewers={setOpposedReviewers}
                  />
                )}
                {currentStep === 6 && (
                  <Step6
                    coverLetterText={coverLetterText} setCoverLetterText={setCoverLetterText}
                    coverLetterFile={coverLetterFile} setCoverLetterFile={setCoverLetterFile}
                    hasFunding={hasFunding} setHasFunding={setHasFunding}
                    funders={funders} setFunders={setFunders}
                    wasConferenceAccepted={wasConferenceAccepted} setWasConferenceAccepted={setWasConferenceAccepted}
                    conferenceName={conferenceName} setConferenceName={setConferenceName}
                    hasSupplementaryMaterials={hasSupplementaryMaterials} setHasSupplementaryMaterials={setHasSupplementaryMaterials}
                    confirmPlagiarismPolicy={confirmPlagiarismPolicy} setConfirmPlagiarismPolicy={setConfirmPlagiarismPolicy}
                    confirmPaperAccuracy={confirmPaperAccuracy} setConfirmPaperAccuracy={setConfirmPaperAccuracy}
                  />
                )}
                {currentStep === 7 && (
                  <Step7
                    paperType={paperType} title={title} abstract={abstract}
                    keywords={keywords} authors={authors} files={files}
                    coverLetterText={coverLetterText} coverLetterFile={coverLetterFile}
                    hasFunding={hasFunding} funders={funders}
                    wasConferenceAccepted={wasConferenceAccepted} conferenceName={conferenceName}
                    hasSupplementaryMaterials={hasSupplementaryMaterials}
                    confirmPlagiarismPolicy={confirmPlagiarismPolicy}
                    confirmPaperAccuracy={confirmPaperAccuracy}
                    goToStep={goToStep}
                    hasViewedProof={hasViewedProof} setHasViewedProof={setHasViewedProof}
                    previewLoading={previewLoading} setPreviewLoading={setPreviewLoading}
                    wantsReviewerRole={wantsReviewerRole} setWantsReviewerRole={setWantsReviewerRole}
                    suggestedReviewers={suggestedReviewers} opposedReviewers={opposedReviewers}
                  />
                )}
              </div>
              
              {/* Navigation Buttons */}
              <div className="px-8 py-5 bg-slate-50 border-t border-slate-200 flex justify-between">
                <button
                  onClick={() => currentStep > 1 && setCurrentStep(currentStep - 1)}
                  disabled={currentStep === 1}
                  className="px-5 py-2.5 border border-slate-300 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  ‹ Previous Step
                </button>
                <div className="flex gap-3">
                  <button onClick={handleSave} className="px-5 py-2.5 border border-slate-300 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100 transition">
                    Save
                  </button>
                  {currentStep < 7 ? (
                    <button onClick={handleSaveAndContinue} className="px-6 py-2.5 bg-emerald-600 text-white rounded-lg text-sm font-semibold hover:bg-emerald-700 transition">
                      Save & Continue ›
                    </button>
                  ) : (
                    <button onClick={handleSubmit} disabled={loading} className="px-6 py-2.5 bg-emerald-600 text-white rounded-lg text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 transition">
                      {loading ? "Submitting..." : "Submit Manuscript"}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Sidebar Component
function Sidebar({ steps, currentStep, completedSteps, goToStep }) {
  return (
    <div className="w-72 flex-shrink-0">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden sticky top-8">
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200">
          <h2 className="text-slate-800 font-bold text-lg">Submission</h2>
        </div>
        <nav className="p-2 space-y-1">
          {steps.map((step) => {
            const isCompleted = completedSteps.includes(step.id);
            const isCurrent = currentStep === step.id;
            const isAccessible = step.id <= currentStep || completedSteps.includes(step.id - 1);
            
            return (
              <button
                key={step.id}
                onClick={() => isAccessible && goToStep(step.id)}
                disabled={!isAccessible}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-all ${
                  isCurrent
                    ? "bg-emerald-50 text-black shadow-sm ring-1 ring-emerald-200"
                    : isCompleted
                    ? "text-black hover:bg-slate-50"
                    : isAccessible
                    ? "text-black hover:bg-slate-50"
                    : "text-slate-400 cursor-not-allowed"
                }`}
              >
                <span className={`flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold shadow-sm transition-colors ${
                  isCompleted ? "bg-emerald-100 text-emerald-700" : isCurrent ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-500 border border-slate-200"
                }`}>
                  {isCompleted ? "✓" : step.id}
                </span>
                <span className="text-sm font-bold">{step.label}</span>
                {isCurrent && <span className="ml-auto text-emerald-600">›</span>}
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

// Step 1: Type, Title, Abstract
function Step1({ paperType, setPaperType, title, setTitle, abstract, setAbstract, wordCount }) {
  return (
    <div className="space-y-8">
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
        <p className="text-sm text-amber-800">
          <strong>NOTE:</strong> To ensure anonymous review, when you submit a revision do NOT place any author identifying information in the &lsquo;Response to Decision Letter&rsquo; box.
        </p>
      </div>
      
      <div>
        <label className="block text-sm font-semibold text-slate-900 mb-3">
          <span className="text-red-500">*</span> Type
        </label>
        <div className="border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase">Choice</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase">Type</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {PAPER_TYPES.map((type) => (
                <tr key={type.id} className={`hover:bg-slate-50 transition cursor-pointer ${paperType === type.id ? "bg-emerald-50" : ""}`} onClick={() => setPaperType(type.id)}>
                  <td className="px-4 py-3">
                    <input type="radio" name="paperType" checked={paperType === type.id} onChange={() => setPaperType(type.id)} className="w-4 h-4 text-emerald-600" />
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-800">{type.label}</td>
                  <td className="px-4 py-3 text-sm text-slate-500 italic">{type.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <div className="flex justify-between items-center mb-2">
          <label className="text-sm font-semibold text-slate-900"><span className="text-red-500">*</span> Title</label>
          <span className="text-xs text-slate-500">{wordCount(title)} OUT OF 25 WORDS</span>
        </div>
        <textarea
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          rows={2}
          className="w-full px-4 py-3 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition"
          placeholder="Enter your manuscript title..."
        />
      </div>

      <div>
        <div className="flex justify-between items-center mb-2">
          <label className="text-sm font-semibold text-slate-900"><span className="text-red-500">*</span> Abstract</label>
          <span className="text-xs text-slate-500">{wordCount(abstract)} OUT OF 300 WORDS</span>
        </div>
        <textarea
          value={abstract}
          onChange={(e) => setAbstract(e.target.value)}
          rows={8}
          className="w-full px-4 py-3 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition"
          placeholder="Write or paste your abstract here..."
        />
      </div>
    </div>
  );
}

// Step 2: File Upload
function Step2({ files, handleFileUpload, updateFileDesignation, removeFile }) {
  return (
    <div className="space-y-6">
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
        <p className="text-sm text-amber-800 font-semibold mb-2">UPLOAD INSTRUCTIONS:</p>
        <ol className="text-sm text-amber-800 list-decimal list-inside space-y-1">
          <li>Upload your manuscript as &ldquo;Main Document (PDF)&rdquo; or &ldquo;Main Document (Word)&rdquo; as the first file.</li>
          <li>Upload additional files selecting the appropriate designation.</li>
          <li>Accepted formats: PDF, DOC, DOCX. Maximum file size: {MAX_FILE_MB} MB per file.</li>
        </ol>
      </div>

      {files.length > 0 && (
        <div className="border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase">Order</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase">File</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase"><span className="text-red-500">*</span> File Designation</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase">Upload Date</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {files.map((file, idx) => (
                <tr key={file.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-sm text-slate-600">{idx + 1}</td>
                  <td className="px-4 py-3 text-sm text-slate-800">{file.name} <span className="text-slate-500">({file.size})</span></td>
                  <td className="px-4 py-3">
                    <select
                      value={file.designation}
                      onChange={(e) => updateFileDesignation(file.id, e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
                    >
                      <option value="">Choose File Designation...</option>
                      {FILE_DESIGNATIONS.map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-600">{file.uploadDate}</td>
                  <td className="px-4 py-3">
                    <button onClick={() => removeFile(file.id)} className="text-red-600 hover:text-red-800 text-sm font-medium">Remove</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="border-2 border-dashed border-slate-300 rounded-xl p-8 text-center hover:border-emerald-400 transition">
        <input type="file" id="fileUpload" multiple onChange={handleFileUpload} className="hidden" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" />
        <label htmlFor="fileUpload" className="cursor-pointer">
          <div className="text-slate-400 mb-3">
            <svg className="w-12 h-12 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
          </div>
          <p className="text-sm text-slate-600 font-medium">Click to upload files</p>
          <p className="text-xs text-slate-500 mt-1">PDF, DOC, DOCX up to {MAX_FILE_MB} MB</p>
        </label>
      </div>
    </div>
  );
}

// Step 3: Attributes/Keywords
function Step3({ keywords, keywordInput, setKeywordInput, addKeyword, removeKeyword }) {
  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-600">Select your manuscript attributes/keywords. After you add your keywords, click &ldquo;Save and Continue&rdquo; below.</p>
      
      <div>
        <label className="block text-sm font-semibold text-slate-900 mb-2"><span className="text-red-500">*</span> Keywords</label>
        <div className="flex gap-2">
          <input
            type="text"
            value={keywordInput}
            onChange={(e) => setKeywordInput(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addKeyword())}
            placeholder="Enter a keyword..."
            className="flex-1 px-4 py-3 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500"
          />
          <button onClick={addKeyword} className="px-5 py-3 bg-slate-800 text-white rounded-xl text-sm font-medium hover:bg-slate-700 transition">+ Add</button>
        </div>
      </div>

      {keywords.length >= 6 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
          <p className="text-sm text-amber-800">⚠ The maximum number of 6 keywords has been reached. To add more, remove a current selection.</p>
        </div>
      )}

      <div className="flex justify-end">
        <span className="text-xs bg-slate-100 px-3 py-1 rounded-full text-slate-600">REQUIRED 2, MAX 6</span>
      </div>

      {keywords.length > 0 && (
        <div className="border border-slate-200 rounded-xl overflow-hidden">
          <div className="bg-slate-50 px-4 py-2 border-b border-slate-200">
            <span className="text-xs font-semibold text-slate-600 uppercase">Keywords</span>
          </div>
          <div className="divide-y divide-slate-100">
            {keywords.map((kw, idx) => (
              <div key={idx} className="flex justify-between items-center px-4 py-3 hover:bg-slate-50">
                <span className="text-sm text-slate-800">{kw}</span>
                <button onClick={() => removeKeyword(idx)} className="text-red-600 hover:text-red-800 text-sm font-medium">× Remove</button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// Step 4: Authors & Institutions
function Step4({ authors, addAuthor, updateAuthor, removeAuthor, moveAuthor }) {
  const [verifyingIdx, setVerifyingIdx] = useState(null);
  const [verifiedEmails, setVerifiedEmails] = useState({});

  const validateEmail = (email) => {
    return String(email)
      .toLowerCase()
      .match(
        /^(([^<>()[\]\\.,;:\s@"]+(\.[^<>()[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/
      );
  };

  const handleVerifyEmail = async (idx, email) => {
    if (!email) {
      toast.error("Please enter an email address first");
      return;
    }
    if (!validateEmail(email)) {
      toast.error("Please enter a valid email format");
      return;
    }

    setVerifyingIdx(idx);
    
    // Simulate SMTP / Domain check for "Working Email"
    // In a real app, this would call a backend service that pings the mail server
    try {
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      // Basic check: common fake domains
      const fakeDomains = ['test.com', 'example.com', 'none.com', 'asdf.com'];
      const domain = email.split('@')[1];
      
      if (fakeDomains.includes(domain)) {
        toast.error("This email domain seems inactive or invalid.");
        setVerifiedEmails(prev => ({ ...prev, [idx]: 'invalid' }));
      } else {
        toast.success("Email verified successfully!");
        setVerifiedEmails(prev => ({ ...prev, [idx]: 'valid' }));
      }
    } catch (error) {
      toast.error("Verification failed. Please try again.");
    } finally {
      setVerifyingIdx(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
        <p className="text-sm text-amber-800">
          <strong>IMPORTANT!</strong> Please do not use ALL CAPS when typing your name, institution, or any other information. Every user must have a working email.
        </p>
      </div>

      <div className="space-y-4">
        {authors.map((author, idx) => (
          <div key={idx} className="border border-slate-200 rounded-xl p-5 bg-slate-50/50">
            <div className="flex justify-between items-center mb-4">
              <div className="flex items-center gap-3 flex-wrap">
                <div className="flex flex-col gap-1">
                  <button onClick={() => moveAuthor(idx, -1)} disabled={idx === 0} className="text-slate-400 hover:text-slate-600 disabled:opacity-30">▲</button>
                  <button onClick={() => moveAuthor(idx, 1)} disabled={idx === authors.length - 1} className="text-slate-400 hover:text-slate-600 disabled:opacity-30">▼</button>
                </div>
                <span className="text-sm font-semibold text-slate-700">Author {author.order}</span>
                {/* Display author role badge */}
                {author.authorRole && <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-medium">{author.authorRole}</span>}
                {author.isCorresponding && <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full font-medium">✉ Corresponding</span>}
              </div>
              {authors.length > 1 && (
                <button onClick={() => removeAuthor(idx)} className="text-red-600 hover:text-red-800 text-sm font-medium">Remove</button>
              )}
            </div>
            
            {/* Corresponding Author Checkbox */}
            <div className="mb-3 flex items-center gap-2">
              <input 
                type="checkbox" 
                id={`corresponding-${idx}`}
                checked={author.isCorresponding} 
                onChange={(e) => updateAuthor(idx, 'isCorresponding', e.target.checked)}
                className="w-4 h-4 text-emerald-600 border-slate-300 rounded focus:ring-2 focus:ring-emerald-500"
              />
              <label htmlFor={`corresponding-${idx}`} className="text-sm text-slate-700 cursor-pointer">
                Mark as Corresponding Author
              </label>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <input type="text" placeholder="First Name *" value={author.firstName} onChange={(e) => updateAuthor(idx, 'firstName', e.target.value)} className="px-4 py-2.5 border border-slate-300 rounded-lg text-sm" />
              <input type="text" placeholder="Last Name *" value={author.lastName} onChange={(e) => updateAuthor(idx, 'lastName', e.target.value)} className="px-4 py-2.5 border border-slate-300 rounded-lg text-sm" />
              
              <div className="relative">
                <input 
                  type="email" 
                  placeholder="Email *" 
                  value={author.email} 
                  onChange={(e) => {
                    updateAuthor(idx, 'email', e.target.value);
                    if (verifiedEmails[idx]) {
                      const newVerified = { ...verifiedEmails };
                      delete newVerified[idx];
                      setVerifiedEmails(newVerified);
                    }
                  }} 
                  className={`w-full px-4 py-2.5 border rounded-lg text-sm pr-20 ${
                    verifiedEmails[idx] === 'valid' ? 'border-emerald-500 bg-emerald-50' : 
                    verifiedEmails[idx] === 'invalid' ? 'border-red-500 bg-red-50' : 'border-slate-300'
                  }`} 
                />
                <div className="absolute right-2 top-1.5 flex items-center gap-1">
                  {verifyingIdx === idx ? (
                      <div className="w-4 h-4 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin"></div>
                  ) : verifiedEmails[idx] === 'valid' ? (
                    <span className="text-emerald-600 text-xs font-bold">✓ Verified</span>
                  ) : (
                    <button 
                      onClick={() => handleVerifyEmail(idx, author.email)}
                      className="text-[10px] bg-emerald-600 text-white px-2 py-1 rounded hover:bg-emerald-700 transition font-bold"
                    >
                      VERIFY
                    </button>
                  )}
                </div>
              </div>

              <input type="text" placeholder="ORCID (0000-0000-0000-0000)" value={author.orcid} onChange={(e) => updateAuthor(idx, 'orcid', e.target.value)} className="px-4 py-2.5 border border-slate-300 rounded-lg text-sm" />
              <InstitutionCombobox
                className="col-span-2"
                type="affiliation"
                placeholder="Institution * (search or add)"
                ariaLabel={`Author ${idx + 1} institution`}
                required
                value={author.institution}
                onChange={(v) => updateAuthor(idx, 'institution', v)}
              />
              <input type="text" placeholder="City" value={author.city} onChange={(e) => updateAuthor(idx, 'city', e.target.value)} className="px-4 py-2.5 border border-slate-300 rounded-lg text-sm" />
              <input type="text" placeholder="Country" value={author.country} onChange={(e) => updateAuthor(idx, 'country', e.target.value)} className="px-4 py-2.5 border border-slate-300 rounded-lg text-sm" />
            </div>
          </div>
        ))}
      </div>

      <button onClick={addAuthor} className="w-full py-3 border-2 border-dashed border-slate-300 rounded-xl text-slate-600 font-medium hover:border-emerald-400 hover:text-emerald-600 transition">
        + Add Another Author
      </button>
    </div>
  );
}

// Step 5: Reviewers & Editors
function Step5({ suggestedReviewers, setSuggestedReviewers, opposedReviewers, setOpposedReviewers }) {
  const addReviewer = (type) => {
    const list = type === 'suggested' ? suggestedReviewers : opposedReviewers;
    const setList = type === 'suggested' ? setSuggestedReviewers : setOpposedReviewers;
    
    if (type === 'suggested') {
      setList([...list, { 
        name: '', email: '', institution: '', 
        designation: '', department: '', college: '', 
        university: '', phone: '', expertise: '', country: '' 
      }]);
    } else {
      setList([...list, { name: '', email: '', institution: '' }]);
    }
  };

  const updateReviewer = (type, idx, field, value) => {
    const setList = type === 'suggested' ? setSuggestedReviewers : setOpposedReviewers;
    // Phone numbers are digits only
    const clean = field === 'phone' ? digitsOnly(value).slice(0, PHONE_MAX_DIGITS) : value;
    setList(prev => prev.map((r, i) => (i === idx ? { ...r, [field]: clean } : r)));
  };

  const removeReviewer = (type, idx) => {
    const list = type === 'suggested' ? suggestedReviewers : opposedReviewers;
    const setList = type === 'suggested' ? setSuggestedReviewers : setOpposedReviewers;
    setList(list.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-8">
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6">
        <p className="text-sm text-amber-800">
          <strong>Reviewer Requirements:</strong> You must suggest at least <strong>2 different reviewers</strong>, none of them an author of this paper or on your opposed list. Give each reviewer&rsquo;s own email and phone number (digits only), a university <em>or</em> an affiliation/institution, and their area of expertise.
        </p>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-slate-900 mb-3">Suggested Reviewers <span className="text-red-500">* (Min. 2 Required)</span></h3>
        {suggestedReviewers.map((r, idx) => (
          <div key={idx} className="border border-slate-200 rounded-xl p-5 mb-4 bg-slate-50/50">
            <div className="flex justify-between items-center mb-4">
              <span className="text-sm font-bold text-slate-700">Reviewer {idx + 1}</span>
              <button onClick={() => removeReviewer('suggested', idx)} className="text-red-600 hover:text-red-800 text-sm font-medium">Remove</button>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <input type="text" placeholder="Full Name *" value={r.name} onChange={(e) => updateReviewer('suggested', idx, 'name', e.target.value)} className="px-4 py-2.5 border border-slate-300 rounded-lg text-sm" />
              <input type="text" placeholder="Designation *" value={r.designation} onChange={(e) => updateReviewer('suggested', idx, 'designation', e.target.value)} className="px-4 py-2.5 border border-slate-300 rounded-lg text-sm" />
              
              <input type="text" placeholder="Department *" value={r.department} onChange={(e) => updateReviewer('suggested', idx, 'department', e.target.value)} className="px-4 py-2.5 border border-slate-300 rounded-lg text-sm" />
              <InstitutionCombobox
                type="college"
                placeholder="College Name (search or add)"
                ariaLabel={`Reviewer ${idx + 1} college`}
                value={r.college}
                onChange={(v) => updateReviewer('suggested', idx, 'college', v)}
              />

              <InstitutionCombobox
                type="university"
                placeholder="University (or affiliation) *"
                ariaLabel={`Reviewer ${idx + 1} university`}
                value={r.university}
                onChange={(v) => updateReviewer('suggested', idx, 'university', v)}
              />
              <InstitutionCombobox
                type="affiliation"
                placeholder="Affiliation/Institution (or university) *"
                ariaLabel={`Reviewer ${idx + 1} affiliation or institution`}
                value={r.institution}
                onChange={(v) => updateReviewer('suggested', idx, 'institution', v)}
              />

              <input
                type="tel"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                maxLength={PHONE_MAX_DIGITS}
                placeholder={`Phone Number * (digits only, ${PHONE_MIN_DIGITS}-${PHONE_MAX_DIGITS})`}
                aria-label={`Reviewer ${idx + 1} phone number`}
                value={r.phone}
                onChange={(e) => updateReviewer('suggested', idx, 'phone', e.target.value)}
                className="px-4 py-2.5 border border-slate-300 rounded-lg text-sm"
              />
              <input type="email" placeholder="Email ID *" value={r.email} onChange={(e) => updateReviewer('suggested', idx, 'email', e.target.value)} className="px-4 py-2.5 border border-slate-300 rounded-lg text-sm" />
              
              <input type="text" placeholder="Country *" value={r.country} onChange={(e) => updateReviewer('suggested', idx, 'country', e.target.value)} className="px-4 py-2.5 border border-slate-300 rounded-lg text-sm" />
              <input type="text" placeholder="Area of Interest & Expertise *" value={r.expertise} onChange={(e) => updateReviewer('suggested', idx, 'expertise', e.target.value)} className="md:col-span-2 px-4 py-2.5 border border-slate-300 rounded-lg text-sm" />
            </div>
          </div>
        ))}
        <button onClick={() => addReviewer('suggested')} className="w-full py-3 border-2 border-dashed border-slate-300 rounded-xl text-emerald-600 font-medium hover:border-emerald-400 hover:bg-emerald-50 transition">+ Add Suggested Reviewer</button>
      </div>

      <div className="pt-6 border-t border-slate-200">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">Opposed Reviewers (Optional)</h3>
        {opposedReviewers.map((r, idx) => (
          <div key={idx} className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3 p-4 border border-slate-200 rounded-xl bg-slate-50/50 relative">
             <button onClick={() => removeReviewer('opposed', idx)} className="absolute top-2 right-2 text-red-600 hover:text-red-800 text-lg leading-none">×</button>
            <input type="text" placeholder="Name" value={r.name} onChange={(e) => updateReviewer('opposed', idx, 'name', e.target.value)} className="px-4 py-2.5 border border-slate-300 rounded-lg text-sm" />
            <input type="email" placeholder="Email" value={r.email} onChange={(e) => updateReviewer('opposed', idx, 'email', e.target.value)} className="px-4 py-2.5 border border-slate-300 rounded-lg text-sm" />
            <InstitutionCombobox
              type="affiliation"
              placeholder="Institution"
              ariaLabel={`Opposed reviewer ${idx + 1} institution`}
              value={r.institution}
              onChange={(v) => updateReviewer('opposed', idx, 'institution', v)}
            />
          </div>
        ))}
        <button onClick={() => addReviewer('opposed')} className="text-slate-500 text-sm font-medium hover:text-slate-700 underline decoration-slate-300 underline-offset-4">+ Add Opposed Reviewer</button>
      </div>
    </div>
  );
}

// Step 6: Details & Comments (Enhanced)
function Step6({ 
  coverLetterText, setCoverLetterText, coverLetterFile, setCoverLetterFile,
  hasFunding, setHasFunding, funders, setFunders,
  wasConferenceAccepted, setWasConferenceAccepted, conferenceName, setConferenceName,
  hasSupplementaryMaterials, setHasSupplementaryMaterials,
  confirmPlagiarismPolicy, setConfirmPlagiarismPolicy,
  confirmPaperAccuracy, setConfirmPaperAccuracy
}) {
  const addFunder = () => {
    setFunders([...funders, { name: '', grantNumber: '' }]);
  };

  const updateFunder = (idx, field, value) => {
    const updated = [...funders];
    updated[idx][field] = value;
    setFunders(updated);
  };

  const removeFunder = (idx) => {
    setFunders(funders.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-8">
      <p className="text-sm text-slate-600">
        Enter or paste your cover letter text into the &ldquo;Cover Letter&rdquo; box below. If you would like to attach a file containing your cover letter, click the &ldquo;Select File&rdquo; button. Answer any remaining questions appropriately.
      </p>
      <p className="text-xs text-red-500">* = Required Fields</p>

      {/* Cover Letter Section */}
      <div className="border-t border-slate-200 pt-6">
        <h3 className="text-lg font-semibold text-slate-900 mb-4">Cover Letter</h3>
        <div>
          <label className="block text-sm font-semibold text-slate-900 mb-2">Write Cover Letter</label>
          <div className="flex gap-2 mb-2">
            <button type="button" className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-700 hover:bg-slate-50">Preview</button>
            <button type="button" className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-700 hover:bg-slate-50">Ω Special Characters</button>
          </div>
          <div className="relative">
            <textarea
              value={coverLetterText}
              onChange={(e) => setCoverLetterText(e.target.value)}
              rows={6}
              maxLength={32768}
              className="w-full px-4 py-3 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500"
              placeholder="Enter your cover letter here..."
            />
            <span className="absolute bottom-2 right-3 text-xs text-slate-400">{coverLetterText.length} OUT OF 32768 CHARACTERS</span>
          </div>
        </div>
        <div className="mt-4">
          <label className="block text-sm font-semibold text-slate-900 mb-2">Upload Cover Letter</label>
          <div className="flex gap-3">
            <label className="cursor-pointer">
              <span className="inline-flex items-center gap-2 px-4 py-2 border border-slate-300 rounded-lg text-sm text-slate-700 hover:bg-slate-50">
                📄 1. Select File
              </span>
              <input
                type="file"
                className="hidden"
                accept=".pdf,.doc,.docx"
                onChange={(e) => {
                  const file = e.target.files?.[0] || null;
                  e.target.value = "";
                  if (!file) return;
                  if (!hasDocumentExtension(file.name)) { toast.error("The cover letter must be a PDF, DOC or DOCX file"); return; }
                  if (file.size > MAX_FILE_BYTES) { toast.error(`The cover letter file is larger than ${MAX_FILE_MB} MB`); return; }
                  setCoverLetterFile(file);
                }}
              />
            </label>
            {coverLetterFile && (
              <span className="flex items-center gap-2 text-sm text-emerald-600">
                ✓ {coverLetterFile.name}
                <button onClick={() => setCoverLetterFile(null)} className="text-red-500 hover:text-red-700">×</button>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Funding Section */}
      <div className="border-t border-slate-200 pt-6">
        <h3 className="text-lg font-semibold text-slate-900 mb-4">Funding</h3>
        <div>
          <label className="block text-sm font-semibold text-slate-900 mb-3">
            <span className="text-red-500">*</span> Is there funding to report for this submission?
          </label>
          <div className="flex gap-6">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="radio" name="hasFunding" checked={hasFunding === true} onChange={() => setHasFunding(true)} className="w-4 h-4 text-emerald-600" />
              <span className="text-sm text-slate-700">Yes</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="radio" name="hasFunding" checked={hasFunding === false} onChange={() => setHasFunding(false)} className="w-4 h-4 text-emerald-600" />
              <span className="text-sm text-slate-700">No</span>
            </label>
          </div>
        </div>
        {hasFunding && (
          <div className="mt-4">
            <h4 className="text-sm font-semibold text-slate-900 mb-3">Funders</h4>
            {funders.length > 0 ? (
              <div className="border border-slate-200 rounded-xl overflow-hidden mb-3">
                <table className="w-full">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2 text-left text-xs font-semibold text-slate-600 uppercase">Actions</th>
                      <th className="px-4 py-2 text-left text-xs font-semibold text-slate-600 uppercase">Funder</th>
                      <th className="px-4 py-2 text-left text-xs font-semibold text-slate-600 uppercase">Grant / Award Number</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {funders.map((f, idx) => (
                      <tr key={idx}>
                        <td className="px-4 py-2">
                          <button onClick={() => removeFunder(idx)} className="text-red-600 hover:text-red-800 text-sm">Remove</button>
                        </td>
                        <td className="px-4 py-2">
                          <input type="text" value={f.name} onChange={(e) => updateFunder(idx, 'name', e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" placeholder="Funder name" />
                        </td>
                        <td className="px-4 py-2">
                          <input type="text" value={f.grantNumber} onChange={(e) => updateFunder(idx, 'grantNumber', e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" placeholder="Grant number" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-slate-500 italic mb-3">No Funders Entered</p>
            )}
            <button onClick={addFunder} className="px-4 py-2 border border-slate-300 rounded-lg text-sm text-slate-700 hover:bg-slate-50">Add Funder</button>
          </div>
        )}
      </div>

      {/* Conference Acceptance */}
      <div className="border-t border-slate-200 pt-6">
        <label className="block text-sm font-semibold text-slate-900 mb-3">
          <span className="text-red-500">*</span> Has this manuscript been accepted to a conference previously?
        </label>
        <div className="flex gap-6 mb-3">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="radio" name="conferenceAccepted" checked={wasConferenceAccepted === true} onChange={() => setWasConferenceAccepted(true)} className="w-4 h-4 text-emerald-600" />
            <span className="text-sm text-slate-700">Yes</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="radio" name="conferenceAccepted" checked={wasConferenceAccepted === false} onChange={() => setWasConferenceAccepted(false)} className="w-4 h-4 text-emerald-600" />
            <span className="text-sm text-slate-700">No</span>
          </label>
        </div>
        {wasConferenceAccepted && (
          <div>
            <label className="block text-sm text-amber-700 mb-2">If yes, what conference?</label>
            <input
              type="text"
              value={conferenceName}
              onChange={(e) => setConferenceName(e.target.value)}
              className="w-full max-w-md px-4 py-3 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500"
              placeholder="Conference name"
            />
            <p className="mt-2 text-xs text-amber-600 bg-amber-50 p-3 rounded-lg">
              Please upload conference paper with brief statement detailing difference between the first submission and this extended version. Upload file to supplementary files not for review.
            </p>
          </div>
        )}
      </div>

      {/* Supplementary Materials */}
      <div className="border-t border-slate-200 pt-6">
        <label className="block text-sm font-semibold text-slate-900 mb-3">Do you have electronic supplementary materials?</label>
        <div className="flex gap-6">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="radio" name="supplementary" checked={hasSupplementaryMaterials === true} onChange={() => setHasSupplementaryMaterials(true)} className="w-4 h-4 text-emerald-600" />
            <span className="text-sm text-slate-700">Yes</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="radio" name="supplementary" checked={hasSupplementaryMaterials === false} onChange={() => setHasSupplementaryMaterials(false)} className="w-4 h-4 text-emerald-600" />
            <span className="text-sm text-slate-700">No</span>
          </label>
        </div>
      </div>

      {/* Plagiarism Policy */}
      <div className="border-t border-slate-200 pt-6">
        <label className="block text-sm font-semibold text-slate-900 mb-3">
          <span className="text-red-500">*</span> Plagiarism Policy
        </label>
        <label className="flex items-start gap-3 p-4 border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer">
          <input type="checkbox" checked={confirmPlagiarismPolicy} onChange={(e) => setConfirmPlagiarismPolicy(e.target.checked)} className="mt-1 w-4 h-4 text-emerald-600" />
          <span className="text-sm text-slate-700">
            <span className="text-red-500">*</span> The journal uses automated plagiarism checking services. Any submission is subject to such a check. Confirm that you are familiar with the journal&rsquo;s Plagiarism Policy.
          </span>
        </label>
      </div>

      {/* Confirm Accuracy */}
      <div className="border-t border-slate-200 pt-6">
        <h4 className="text-sm font-semibold text-slate-900 mb-3">CONFIRM ACCURACY OF PAPER INFORMATION:</h4>
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-4">
          <p className="text-sm text-amber-800">
            If your submitted manuscript is accepted for publication, the author list, author order, contact author, and all departments and affiliations as they have been entered by you in Steps 1-4 of the online author submission form, and as they are listed on the final confirmation page, are <strong>exactly how they will appear in your published article</strong>.
          </p>
        </div>
        <label className="flex items-start gap-3 p-4 border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer">
          <input type="checkbox" checked={confirmPaperAccuracy} onChange={(e) => setConfirmPaperAccuracy(e.target.checked)} className="mt-1 w-4 h-4 text-emerald-600" />
          <span className="text-sm text-slate-700">
            <span className="text-red-500">*</span> To confirm that you have reviewed all title, author, and affiliation information in the submission form and the manuscript for accuracy, and approve its exact use in the final, published article, please check the box to the right.
          </span>
        </label>
      </div>
    </div>
  );
}

// Step 7: Review & Submit (Enhanced with Verification)
function Step7({ 
  paperType, title, abstract, keywords, authors, files,
  coverLetterText, coverLetterFile, hasFunding, funders,
  wasConferenceAccepted, conferenceName, hasSupplementaryMaterials,
  confirmPlagiarismPolicy, confirmPaperAccuracy,
  goToStep, hasViewedProof, setHasViewedProof, previewLoading, setPreviewLoading,
  wantsReviewerRole, setWantsReviewerRole, suggestedReviewers, opposedReviewers
}) {
  const [pdfUrl, setPdfUrl] = useState(null);
  const [showPdfModal, setShowPdfModal] = useState(false);

  const handlePreviewPDF = async () => {
    setPreviewLoading(true);
    try {
      // Get manuscript file (first file with "Main Document" designation, or first PDF)
      const manuscriptFile = files.find(f => f.designation?.includes('Main Document')) || files.find(f => f.name?.endsWith('.pdf')) || files[0];
      
      if (!manuscriptFile || !manuscriptFile.file) {
        toast.error('Please upload a manuscript file in Step 2 to generate a preview.');
        return;
      }

      const formData = new FormData();
      formData.append('manuscript', manuscriptFile.file);
      // Uploaded cover letter file, or the typed text
      if (coverLetterFile) {
        formData.append('coverLetter', coverLetterFile);
      } else {
        formData.append('coverLetterText', coverLetterText.trim() || 'Cover letter: not provided');
      }

      const token = localStorage.getItem('token');
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/merge-preview`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
        body: formData,
      });

      if (response.status === 401) {
        toast.error('Your session has expired. Please log in again.');
        return;
      }
      if (response.ok) {
        const blob = await response.blob();
        const pdfBlob = new Blob([blob], { type: 'application/pdf' });
        const url = URL.createObjectURL(pdfBlob);
        setPdfUrl(url);
        setShowPdfModal(true);
        setHasViewedProof(true);
      } else {
        const data = await response.json().catch(() => ({}));
        toast.error(data.message || 'Failed to generate PDF preview. Please ensure your files are valid PDF or Word documents.');
      }
    } catch (error) {
      console.error('Preview error:', error);
      toast.error('Error generating preview: ' + error.message);
    } finally {
      setPreviewLoading(false);
    }
  };

  const closePdfModal = () => {
    setShowPdfModal(false);
    if (pdfUrl) {
      URL.revokeObjectURL(pdfUrl);
      setPdfUrl(null);
    }
  };

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-emerald-700"><span className="text-red-500">*</span> Verify Step Information</h2>

      {/* Step 1 Summary */}
      <StepSummary onEdit={goToStep} stepNum={1} stepTitle="Type, Title, & Abstract">
        <Row label="Manuscript Type" value={PAPER_TYPES.find(p => p.id === paperType)?.label} />
        <Row label="Title" value={title} />
        <Row label="Abstract" value={
          abstract.length > 200 
            ? <><span>{abstract.slice(0, 200)}...</span> <button className="text-emerald-600 text-xs">More...</button></>
            : abstract
        } />
      </StepSummary>

      {/* Step 2 Summary */}
      <StepSummary onEdit={goToStep} stepNum={2} stepTitle="File Upload">
        {files.map((f, i) => (
          <Row key={i} label={`File ${i + 1}`} value={<a href="#" className="text-emerald-600 hover:underline">{f.name}</a>} />
        ))}
        {files.length === 0 && <Row label="Files" value="No files uploaded" />}
      </StepSummary>

      {/* Step 3 Summary */}
      <StepSummary onEdit={goToStep} stepNum={3} stepTitle="Attributes">
        <Row label="Keywords" value={
          keywords.length > 0 ? (
            <ul className="list-disc list-inside">
              {keywords.map((k, i) => <li key={i}>{k}</li>)}
            </ul>
          ) : "No keywords added"
        } />
      </StepSummary>

      {/* Step 4 Summary */}
      <StepSummary onEdit={goToStep} stepNum={4} stepTitle="Authors & Institutions">
        {authors.map((a, i) => (
          <Row key={i} label={`Author ${i + 1}`} value={
            <div>
              <div className="font-medium">{a.firstName} {a.lastName}</div>
              <div className="text-emerald-600">{a.email}</div>
              {a.orcid && <div className="text-slate-500 flex items-center gap-1"><span className="text-emerald-600">ℹ</span> {a.orcid} ✓</div>}
              <div className="text-slate-600 mt-1">{a.institution}{a.city && `, ${a.city}`}{a.country && `, ${a.country}`}</div>
            </div>
          } />
        ))}
      </StepSummary>

      {/* Step 5 Summary */}
      <StepSummary onEdit={goToStep} stepNum={5} stepTitle="Reviewers & Editors">
        <Row label="Suggested Reviewers" value={
          suggestedReviewers.length ? (
            <ul className="list-disc list-inside">
              {suggestedReviewers.map((r, i) => (
                <li key={i}>{r.name} &mdash; {r.university || r.institution}{r.country ? `, ${r.country}` : ""}</li>
              ))}
            </ul>
          ) : "None"
        } />
        {opposedReviewers.some(r => r.name) && (
          <Row label="Opposed Reviewers" value={opposedReviewers.filter(r => r.name).map(r => r.name).join(", ")} />
        )}
      </StepSummary>

      {/* Step 6 Summary */}
      <StepSummary onEdit={goToStep} stepNum={6} stepTitle="Details & Comments">
        <Row label="Cover Letter" value={coverLetterText || coverLetterFile?.name || "Not provided"} />
        <Row label="Funding" value={hasFunding ? `${funders.length} funder(s) reported` : "There are no funders to report for this submission"} />
      </StepSummary>

      {/* Conference & Supplementary Questions */}
      <div className="border-t border-slate-200 pt-6">
        <div className="mb-4">
          <label className="block text-sm font-semibold text-slate-900 mb-2">
            <span className="text-red-500">*</span> Has this manuscript been accepted to a conference previously?
          </label>
          <p className="text-sm text-slate-800 ml-4">{wasConferenceAccepted ? "Yes" : "No"}</p>
          {wasConferenceAccepted && conferenceName && (
            <>
              <label className="block text-sm text-amber-700 mt-2 mb-1">If yes, what conference?</label>
              <p className="text-sm text-slate-800 ml-4">{conferenceName}</p>
            </>
          )}
        </div>
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mb-4">
          <p className="text-xs text-amber-700">
            Please upload conference paper with brief statement detailing difference between the first submission and this extended version. Upload file to supplementary files not for review.
          </p>
        </div>
        <div className="mb-4">
          <label className="block text-sm font-semibold text-slate-900 mb-2">Do you have electronic supplementary materials?</label>
          <p className="text-sm text-slate-800 ml-4 flex items-center gap-2">
            {hasSupplementaryMaterials ? "Yes" : <><span className="text-emerald-600">✓</span> No</>}
          </p>
        </div>
      </div>

      {/* Plagiarism Policy Confirmation */}
      <div className="border-t border-slate-200 pt-6">
        <label className="block text-sm font-semibold text-slate-900 mb-3">
          <span className="text-red-500">*</span> Plagiarism Policy
        </label>
        <p className="text-sm text-slate-700 flex items-start gap-2">
          {confirmPlagiarismPolicy ? (
            <span className="text-emerald-600 mt-0.5">✓</span>
          ) : (
            <span className="text-amber-500 mt-0.5">○</span>
          )}
          <span>The journal uses automated plagiarism checking services. Any submission is subject to such a check. Confirm that you are familiar with the journal&rsquo;s Plagiarism Policy.</span>
        </p>
      </div>

      {/* Confirm Accuracy */}
      <div className="border-t border-slate-200 pt-6">
        <h4 className="text-sm font-semibold text-slate-900 mb-3">CONFIRM ACCURACY OF PAPER INFORMATION:</h4>
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-4">
          <p className="text-sm text-amber-800">
            If your submitted manuscript is accepted for publication, the author list, author order, contact author, and all departments and affiliations as they have been entered by you in Steps 1-4 of the online author submission form, and as they are listed on the final confirmation page, are <strong>exactly how they will appear in your published article</strong>.
          </p>
        </div>
        <p className="text-sm text-slate-700 flex items-start gap-2">
          {confirmPaperAccuracy ? (
            <span className="text-emerald-600 mt-0.5">✓</span>
          ) : (
            <span className="text-amber-500 mt-0.5">○</span>
          )}
          <span>To confirm that you have reviewed all title, author, and affiliation information in the submission form and the manuscript for accuracy, and approve its exact use in the final, published article.</span>
        </p>
      </div>

      {/* Become a Reviewer Section */}
      <div className="border-t border-slate-200 pt-6">
        <h4 className="text-sm font-semibold text-slate-900 mb-3">CONTRIBUTION OPPORTUNITY:</h4>
        <div className="bg-emerald-50 border border-sky-100 rounded-xl p-4 mb-4">
          <p className="text-sm text-emerald-800 italic">
            &ldquo;Your expertise is valuable to our community. By becoming a reviewer, you help maintain the high standards of our journal and stay at the forefront of research in your field.&rdquo;
          </p>
        </div>
        <label className="flex items-start gap-3 p-4 border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer transition-colors group">
          <input 
            type="checkbox" 
            checked={wantsReviewerRole} 
            onChange={(e) => setWantsReviewerRole(e.target.checked)} 
            className="mt-1 w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500" 
          />
          <div className="flex flex-col">
            <span className="text-sm font-semibold text-slate-900 group-hover:text-emerald-700 transition-colors">
              I wish to become a reviewer for this journal.
            </span>
            <span className="text-xs text-slate-500 mt-1">
              The editors will be told about your offer and may add you as a reviewer after checking your profile. (Faculty only, not eligible for students)
            </span>
          </div>
        </label>
      </div>

      {/* View Proof Section */}
      <div className="border-t border-slate-200 pt-6">
        <h3 className="text-xl font-bold text-emerald-700 mb-4"><span className="text-red-500">*</span> View Proof</h3>
        <p className="text-sm text-slate-700 mb-4">You must view the PDF proof before you can submit</p>
        <div className="flex gap-3">
          <button
            onClick={handlePreviewPDF}
            disabled={previewLoading}
            className={`px-6 py-3 rounded-lg text-sm font-semibold transition flex items-center gap-2 ${
              hasViewedProof 
                ? 'bg-emerald-600 text-white hover:bg-emerald-700' 
                : 'bg-emerald-600 text-white hover:bg-emerald-700'
            }`}
          >
            {previewLoading ? (
              <>
                <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Generating PDF...
              </>
            ) : (
              <>
                {hasViewedProof && <span>✓</span>}
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                </svg>
                Preview PDF
              </>
            )}
          </button>
        </div>
        {hasViewedProof && <p className="text-sm text-emerald-600 mt-3 flex items-center gap-1"><span>✓</span> PDF proof viewed successfully</p>}
      </div>

      {/* PDF Preview Modal - ScholarOne Style Redesign */}
      {showPdfModal && pdfUrl && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 md:p-8">
          <div className="bg-white w-full h-full max-w-6xl rounded-lg shadow-2xl flex flex-col overflow-hidden border border-slate-300">
            {/* Window Header */}
            <div className="bg-[#f0f0f0] border-b border-slate-300 px-4 py-2 flex justify-between items-center">
              <div className="flex items-center gap-2">
                <div className="flex gap-1.5">
                  <div className="w-3 h-3 rounded-full bg-red-400"></div>
                  <div className="w-3 h-3 rounded-full bg-amber-400"></div>
                  <div className="w-3 h-3 rounded-full bg-emerald-400"></div>
                </div>
                <span className="ml-4 text-xs font-medium text-slate-500 truncate max-w-md">
                  Submission proof (cover letter and manuscript)
                </span>
              </div>
              <button 
                onClick={closePdfModal}
                className="text-slate-400 hover:text-slate-600 transition"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex flex-1 overflow-hidden">
              {/* Left Sidebar */}
              <div className="w-64 bg-[#f8f9fa] border-r border-slate-200 flex flex-col p-4 overflow-y-auto">
                <p className="text-[10px] leading-relaxed text-slate-600 mb-6">
                  Below is a list of the files that were uploaded as well as a summary / cover page. Click on a file name to view the proof of that file. Files are listed in the order specified by the author.
                </p>

                <div className="mb-6">
                  <h3 className="text-xs font-bold text-slate-900 border-b border-slate-300 pb-1 mb-3 uppercase tracking-wider">
                    Files Uploaded
                  </h3>
                  <div className="space-y-2">
                    {files.map((f, i) => (
                      <div key={i} className="flex items-start gap-2 group cursor-pointer">
                        <span className="text-emerald-600 mt-1">
                          <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                            <path d="M11 3a1 1 0 100 2h2.586l-6.293 6.293a1 1 0 101.414 1.414L15 6.414V9a1 1 0 102 0V4a1 1 0 00-1-1h-5z" />
                            <path d="M5 5a2 2 0 00-2 2v8a2 2 0 002 2h8a2 2 0 002-2v-3a1 1 0 10-2 0v3H5V7h3a1 1 0 000-2H5z" />
                          </svg>
                        </span>
                        <span className="text-[11px] text-slate-700 group-hover:text-emerald-700 group-hover:underline break-all">
                          {f.name}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mb-6">
                  <h3 className="text-xs font-bold text-slate-900 border-b border-slate-300 pb-1 mb-3 uppercase tracking-wider">
                    Other
                  </h3>
                  <div className="flex items-start gap-2 group cursor-pointer">
                    <span className="text-emerald-600 mt-1">
                      <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                        <path d="M11 3a1 1 0 100 2h2.586l-6.293 6.293a1 1 0 101.414 1.414L15 6.414V9a1 1 0 102 0V4a1 1 0 00-1-1h-5z" />
                        <path d="M5 5a2 2 0 00-2 2v8a2 2 0 002 2h8a2 2 0 002-2v-3a1 1 0 10-2 0v3H5V7h3a1 1 0 000-2H5z" />
                      </svg>
                    </span>
                    <span className="text-[11px] text-slate-700 group-hover:text-emerald-700 group-hover:underline">
                      Cover & Metadata
                    </span>
                  </div>
                </div>

                <div className="mt-auto pt-6">
                  <button 
                    onClick={closePdfModal}
                    className="w-full flex items-center justify-center gap-2 px-3 py-1.5 border border-slate-300 bg-white rounded text-[11px] font-medium text-slate-700 hover:bg-slate-50 transition shadow-sm"
                  >
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                    Close Window
                  </button>
                </div>
              </div>

              {/* Main PDF Content Area */}
              <div className="flex-1 bg-slate-100 flex flex-col">
                {/* PDF Toolbar Mimic */}
                <div className="bg-[#525659] px-4 py-2 flex justify-between items-center text-white">
                  <span className="text-[11px] font-medium opacity-90">{files.find(f => f.designation?.includes('Main'))?.name || 'Manuscript.pdf'}</span>
                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2 text-[11px]">
                      <button className="hover:bg-white/10 p-1 rounded">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                      </button>
                    </div>
                  </div>
                </div>
                
                <div className="flex-1 relative">
                  <iframe
                    src={`${pdfUrl}#toolbar=0&navpanes=0`}
                    className="w-full h-full border-none"
                    title="PDF Proof Preview"
                  />
                  
                  {/* Watermark overlay (Optional, but looks professional) */}
                  <div className="absolute top-4 right-4 pointer-events-none opacity-20 rotate-12">
                     <span className="text-4xl font-black text-slate-400 select-none">PROOF</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Summary blocks for the review step (top level so React does not recreate them on every render)
const StepSummary = ({ stepNum, stepTitle, onEdit, children }) => (
  <div className="border border-slate-200 rounded-xl overflow-hidden mb-4">
    <div className="bg-slate-50 px-5 py-3 border-b border-slate-200 flex justify-between items-center">
      <span className="font-semibold text-slate-800 flex items-center gap-2">
        <span className="text-emerald-600">✓</span> Step {stepNum}: {stepTitle}
      </span>
      <button onClick={() => onEdit(stepNum)} className="px-3 py-1 border border-slate-300 rounded-lg text-xs text-slate-600 hover:bg-white">✎ Edit</button>
    </div>
    <div className="p-5">
      <table className="w-full">
        <thead>
          <tr>
            <th className="text-left text-xs font-semibold text-slate-500 uppercase pb-2 w-1/3">Field</th>
            <th className="text-left text-xs font-semibold text-slate-500 uppercase pb-2">Response</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {children}
        </tbody>
      </table>
    </div>
  </div>
);

const Row = ({ label, value }) => (
  <tr>
    <td className="py-3 text-sm font-medium text-slate-600 align-top">{label}</td>
    <td className="py-3 text-sm text-slate-800">{value || <span className="text-slate-400 italic">Not provided</span>}</td>
  </tr>
);
