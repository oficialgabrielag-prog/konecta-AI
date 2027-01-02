import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  BriefcaseBusiness, MapPin, Clock3, Building2, Search, Plus, FileText, ClipboardCheck,
  Users, CheckCircle2, XCircle, CalendarDays, ArrowLeft, ExternalLink, GraduationCap,
  Loader2, BadgeCheck, CircleHelp, Send, ChevronRight, Laptop, Banknote, Filter, ShieldCheck
} from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { employmentService, EmploymentStatus } from '../domains/employment/employmentService';
import { useToast } from '../context/UIContext';

type Job = any;
type Application = any;
type QuestionDraft = { question_type: 'multiple_choice' | 'true_false' | 'short_answer'; prompt: string; options: string[]; correct_answer: any; points: number };

const BLUE = '#0A66F0';
const examForJob = (job: any) => Array.isArray(job?.employment_exams) ? job.employment_exams[0] : job?.employment_exams || null;
const statusLabels: Record<string, string> = {
  sent: 'Candidatura enviada', exam_pending: 'Teste por realizar', exam_completed: 'Teste concluído',
  under_review: 'Em avaliação', interview: 'Entrevista', approved: 'Aprovado', rejected: 'Não selecionado', hired: 'Contratado'
};
const reportReasonLabels: Record<string, string> = { fake_job: 'Vaga falsa', scam: 'Fraude / pedido de pagamento', misleading: 'Informação enganosa', discrimination: 'Discriminação', other: 'Outro' };
const statusStyles: Record<string, string> = {
  sent: 'bg-slate-100 text-slate-700', exam_pending: 'bg-amber-50 text-amber-700',
  exam_completed: 'bg-blue-50 text-blue-700', under_review: 'bg-violet-50 text-violet-700',
  interview: 'bg-cyan-50 text-cyan-700', approved: 'bg-emerald-50 text-emerald-700',
  rejected: 'bg-rose-50 text-rose-700', hired: 'bg-emerald-100 text-emerald-800'
};

export const Employment: React.FC<{ user: any; onOpenAuth: () => void; isAdmin?: boolean }> = ({ user, onOpenAuth, isAdmin = false }) => {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'jobs' | 'applications' | 'employer' | 'admin'>(isAdmin ? 'admin' : 'jobs');
  const [jobReports, setJobReports] = useState<any[]>([]);
  const [reportJob, setReportJob] = useState<Job | null>(null);
  const [reportReason, setReportReason] = useState('fake_job');
  const [reportDescription, setReportDescription] = useState('');
  const [jobs, setJobs] = useState<Job[]>([]);
  const [myApps, setMyApps] = useState<Application[]>([]);
  const [employerJobs, setEmployerJobs] = useState<Job[]>([]);
  const [employerApps, setEmployerApps] = useState<Application[]>([]);
  const [employerAttempts, setEmployerAttempts] = useState<any[]>([]);
  const [organizations, setOrganizations] = useState<any[]>([]);
  const [candidateProfiles, setCandidateProfiles] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [workModeFilter, setWorkModeFilter] = useState<'all'|'onsite'|'hybrid'|'remote'>('all');
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [applyJob, setApplyJob] = useState<Job | null>(null);
  const [coverLetter, setCoverLetter] = useState('');
  const [cvUrl, setCvUrl] = useState('');
  const [cvName, setCvName] = useState('');
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [cvConsent, setCvConsent] = useState(false);
  const [showJobForm, setShowJobForm] = useState(false);
  const [showExamForm, setShowExamForm] = useState<Job | null>(null);
  const [examApplication, setExamApplication] = useState<Application | null>(null);
  const [examAttempt, setExamAttempt] = useState<any>(null);
  const [examQuestions, setExamQuestions] = useState<any[]>([]);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [examMeta, setExamMeta] = useState<any>(null);
  const [activeApplication, setActiveApplication] = useState<Application | null>(null);

  const [jobForm, setJobForm] = useState({
    organization_id: '', title: '', category: 'Geral', description: '', location: 'Angola',
    work_mode: 'onsite', employment_type: 'full_time', salary_min: '', salary_max: '',
    positions: '1', application_deadline: '', requirements: ''
  });
  const [examForm, setExamForm] = useState({
    title: 'Teste de seleção', instructions: 'Responde a todas as perguntas antes de submeter.',
    duration_minutes: '30', passing_score: '60', max_attempts: '1'
  });
  const [questionDrafts, setQuestionDrafts] = useState<QuestionDraft[]>([
    { question_type: 'multiple_choice', prompt: '', options: ['', '', '', ''], correct_answer: 0, points: 1 }
  ]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [jobsRes, orgRes, appsRes] = await Promise.all([
        employmentService.listJobs(),
        employmentService.listEmployerOrganizations(user.id),
        supabase.from('employment_applications')
          .select('*, employment_jobs(id,title,location,employment_type,organization_id,organizations(name),employment_exams(id,title,duration_minutes,passing_score,is_required,reveal_score,max_attempts)), employment_exam_attempts(id,status,score,max_score,passed,submitted_at), employment_application_events(id,previous_status,new_status,note,created_at)')
          .eq('candidate_id', user.id).order('applied_at', { ascending: false })
      ]);
      if (jobsRes.error) throw jobsRes.error;
      setJobs(jobsRes.data || []);
      setOrganizations(orgRes.data || []);
      setMyApps(appsRes.data || []);
      if (isAdmin) {
        const reports = await supabase.from('employment_job_reports').select('*, employment_jobs(title, organizations(name))').order('created_at', { ascending: false });
        if (reports.error) throw reports.error;
        setJobReports(reports.data || []);
      }
      const orgIds = (orgRes.data || []).map((o: any) => o.id);
      if (orgIds.length) {
        const ownJobs = await supabase.from('employment_jobs')
          .select('*, organizations(name,logo_url), employment_exams(id,title,duration_minutes,passing_score,is_required)')
          .in('organization_id', orgIds).order('created_at', { ascending: false });
        if (ownJobs.error) throw ownJobs.error;
        setEmployerJobs(ownJobs.data || []);
        const ids = (ownJobs.data || []).map((j: any) => j.id);
        if (ids.length) {
          const applications = await supabase.from('employment_applications')
            .select('*, employment_jobs(id,title,organization_id), employment_application_events(id,previous_status,new_status,note,created_at)')
            .in('job_id', ids).order('applied_at', { ascending: false });
          if (applications.error) throw applications.error;
          setEmployerApps(applications.data || []);
          const applicationIds = (applications.data || []).map((a: any) => a.id);
          if (applicationIds.length) {
            const attempts = await supabase.from('employment_exam_attempts')
              .select('id,application_id,status,score,max_score,passed,submitted_at,employment_exam_answers(question_id,answer,points_awarded,employment_questions(prompt,question_type))')
              .in('application_id', applicationIds).order('submitted_at', { ascending: false });
            if (attempts.error) throw attempts.error;
            setEmployerAttempts(attempts.data || []);
          } else setEmployerAttempts([]);
          const candidateIds = Array.from(new Set((applications.data || []).map((a: any) => a.candidate_id)));
          if (candidateIds.length) {
            const profiles = await supabase.from('profiles').select('user_id,display_name,username,avatar_url,province,municipality').in('user_id', candidateIds);
            const map: Record<string, any> = {};
            (profiles.data || []).forEach((p: any) => { map[p.user_id] = p; });
            setCandidateProfiles(map);
          } else setCandidateProfiles({});
        } else {
          setEmployerApps([]);
          setEmployerAttempts([]);
          setCandidateProfiles({});
        }
      } else {
        setEmployerJobs([]);
        setEmployerApps([]);
        setEmployerAttempts([]);
      }
    } catch (error: any) {
      console.error('[KONECTA Empregos]', error);
      showToast(error?.message || 'Não foi possível carregar o módulo de empregos.', 'error');
    } finally {
      setLoading(false);
    }
  }, [user.id, showToast, isAdmin]);

  useEffect(() => { void refresh(); }, [refresh]);

  const filteredJobs = useMemo(() => jobs.filter((job) => {
    const term = search.trim().toLowerCase();
    const matchesText = !term || [job.title, job.description, job.category, job.organizations?.name].join(' ').toLowerCase().includes(term);
    const matchesLocation = !locationFilter.trim() || String(job.location || '').toLowerCase().includes(locationFilter.trim().toLowerCase());
    return matchesText && matchesLocation && (workModeFilter === 'all' || job.work_mode === workModeFilter);
  }), [jobs, search, locationFilter, workModeFilter]);

  const createJob = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!jobForm.organization_id || !jobForm.title.trim() || jobForm.description.trim().length < 20) {
      showToast('Escolhe uma empresa e preenche o título e a descrição (mínimo 20 caracteres).', 'error');
      return;
    }
    setSaving(true);
    try {
      const org = organizations.find((o) => o.id === jobForm.organization_id);
      if (!org || org.verification_status !== 'verified' || (org.verified_until && new Date(org.verified_until) <= new Date())) {
        throw new Error('A empresa precisa de ter a verificação ativa para publicar vagas.');
      }
      const { error } = await employmentService.createJob({
        organization_id: jobForm.organization_id, created_by: user.id,
        title: jobForm.title.trim(), category: jobForm.category, description: jobForm.description.trim(),
        location: jobForm.location.trim() || 'Angola', work_mode: jobForm.work_mode,
        employment_type: jobForm.employment_type,
        salary_min: jobForm.salary_min ? Number(jobForm.salary_min) : null,
        salary_max: jobForm.salary_max ? Number(jobForm.salary_max) : null,
        positions: Math.max(1, Number(jobForm.positions) || 1),
        requirements: jobForm.requirements.split(/\r?\n/).map((item) => item.trim()).filter(Boolean),
        application_deadline: jobForm.application_deadline ? new Date(jobForm.application_deadline).toISOString() : null,
        status: 'published'
      });
      if (error) throw error;
      showToast('Vaga publicada com sucesso!', 'success');
      setShowJobForm(false);
      setJobForm({ organization_id: '', title: '', category: 'Geral', description: '', location: 'Angola', work_mode: 'onsite', employment_type: 'full_time', salary_min: '', salary_max: '', positions: '1', application_deadline: '', requirements: '' });
      await refresh();
    } catch (error: any) {
      showToast(error?.message || 'Não foi possível publicar a vaga.', 'error');
    } finally { setSaving(false); }
  };

  const submitApplication = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!applyJob || !cvConsent) {
      showToast('Confirma que autorizas a partilha do CV com esta empresa.', 'error');
      return;
    }
    if (!cvFile && !cvUrl.trim()) {
      showToast('Anexa o teu CV em PDF ou indica um link para o teu CV/portefólio.', 'error');
      return;
    }
    if (cvFile && (cvFile.type !== 'application/pdf' || cvFile.size > 10 * 1024 * 1024)) {
      showToast('O CV deve ser um PDF com tamanho máximo de 10 MB.', 'error');
      return;
    }
    setSaving(true);
    try {
      let storedCvPath = cvUrl.trim() || null;
      if (cvFile) {
        const safeName = cvFile.name.normalize('NFKD').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100);
        const path = `${user.id}/${Date.now()}-${safeName}`;
        const uploaded = await supabase.storage.from('employment-cvs').upload(path, cvFile, { contentType: 'application/pdf', upsert: false });
        if (uploaded.error) throw uploaded.error;
        storedCvPath = uploaded.data.path;
      }
      const { error } = await employmentService.apply({
        job_id: applyJob.id, candidate_id: user.id, cover_letter: coverLetter.trim(),
        cv_url: storedCvPath, cv_file_name: cvFile?.name || cvName.trim() || null, consent_to_share_cv: true,
        status: 'sent'
      });
      if (error) throw error;
      showToast('Candidatura enviada. A empresa será notificada.', 'success');
      setApplyJob(null); setCoverLetter(''); setCvUrl(''); setCvName(''); setCvFile(null); setCvConsent(false);
      await refresh();
    } catch (error: any) {
      showToast(error?.code === '23505' ? 'Já te candidataste a esta vaga.' : (error?.message || 'Falha ao enviar candidatura.'), 'error');
    } finally { setSaving(false); }
  };

  const createExam = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!showExamForm) return;
    if (questionDrafts.some((q) => !q.prompt.trim() || (q.question_type === 'multiple_choice' && (q.options.filter((option) => option.trim()).length < 2 || !q.options[q.correct_answer]?.trim())))) {
      showToast('Completa cada pergunta e adiciona pelo menos duas opções nas perguntas de escolha múltipla.', 'error');
      return;
    }
    setSaving(true);
    try {
      const questions = questionDrafts.map((q) => ({
        question_type: q.question_type, prompt: q.prompt.trim(),
        options: q.question_type === 'true_false' ? ['Verdadeiro', 'Falso'] : q.question_type === 'multiple_choice' ? q.options.filter(Boolean) : [],
        correct_answer: q.question_type === 'short_answer' ? null : q.question_type === 'multiple_choice' ? q.options.map((value, originalIndex) => ({ value, originalIndex })).filter((item) => item.value.trim()).findIndex((item) => item.originalIndex === q.correct_answer) : q.correct_answer,
        points: q.points
      }));
      const { error } = await employmentService.createExam(showExamForm.id, user.id, {
        title: examForm.title, instructions: examForm.instructions,
        duration_minutes: Number(examForm.duration_minutes), passing_score: Number(examForm.passing_score),
        max_attempts: Number(examForm.max_attempts), status: 'published', is_required: true
      }, questions);
      if (error) throw error;
      showToast('Exame publicado. Os candidatos com candidatura ativa serão notificados.', 'success');
      setShowExamForm(null);
      setQuestionDrafts([{ question_type: 'multiple_choice', prompt: '', options: ['', '', '', ''], correct_answer: 0, points: 1 }]);
      await refresh();
    } catch (error: any) {
      showToast(error?.message || 'Não foi possível criar o exame.', 'error');
    } finally { setSaving(false); }
  };

  const openExam = async (application: Application) => {
    const exam = examForJob(application.employment_jobs);
    if (!exam) { showToast('Esta vaga ainda não tem um exame publicado.', 'info'); return; }
    setSaving(true);
    try {
      const [{ data: questions, error: qError }, { data: attempts, error: aError }] = await Promise.all([
        supabase.from('employment_questions').select('id,question_type,prompt,options,points,position').eq('exam_id', exam.id).order('position'),
        supabase.from('employment_exam_attempts').select('id,attempt_number,status,started_at').eq('application_id', application.id).eq('candidate_id', user.id).order('attempt_number', { ascending: false })
      ]);
      if (qError) throw qError;
      if (aError) throw aError;
      const current = (attempts || []).find((a: any) => a.status === 'in_progress');
      if (current) {
        setExamAttempt(current);
        const saved = await supabase.from('employment_exam_answers').select('question_id,answer').eq('attempt_id', current.id);
        if (saved.error) throw saved.error;
        setAnswers(Object.fromEntries((saved.data || []).map((a: any) => [a.question_id, a.answer])));
      } else {
        const nextNumber = (attempts?.length || 0) + 1;
        if (nextNumber > exam.max_attempts) throw new Error('Atingiste o limite de tentativas deste exame.');
        const created = await employmentService.startAttempt(exam.id, application.id, user.id, nextNumber);
        if (created.error) throw created.error;
        setExamAttempt(created.data);
        setAnswers({});
      }
      setRemainingSeconds(Math.max(0, Number(exam.duration_minutes || 30) * 60 - (current ? Math.floor((Date.now() - new Date((current as any).started_at).getTime()) / 1000) : 0)));
      setExamMeta(exam);
      setExamQuestions(questions || []);
      setExamApplication(application);
    } catch (error: any) {
      showToast(error?.message || 'Não foi possível abrir o exame.', 'error');
    } finally { setSaving(false); }
  };

  const saveLiveAnswer = (questionId: string, answer: unknown) => {
    setAnswers((current) => ({ ...current, [questionId]: answer }));
    if (examAttempt?.id) void employmentService.saveAnswer(examAttempt.id, questionId, answer);
  };

  const submitExam = async (automatic = false) => {
    if (!examAttempt) return;
    setSaving(true);
    try {
      if (!automatic) {
        for (const q of examQuestions) {
          if (answers[q.id] === undefined || answers[q.id] === '') throw new Error('Responde a todas as perguntas antes de submeter.');
        }
      }
      for (const q of examQuestions) {
        const value = answers[q.id] === undefined || answers[q.id] === '' ? null : answers[q.id];
        const { error } = await employmentService.saveAnswer(examAttempt.id, q.id, value);
        if (error) throw error;
      }
      const { error } = await employmentService.submitAttempt(examAttempt.id);
      if (error) throw error;
      showToast('Teste submetido. O empresário recebeu uma notificação.', 'success');
      setExamAttempt(null); setExamMeta(null); setExamQuestions([]); setExamApplication(null); setRemainingSeconds(0);
      await refresh();
    } catch (error: any) {
      showToast(error?.message || 'Não foi possível submeter o teste.', 'error');
    } finally { setSaving(false); }
  };

  useEffect(() => {
    if (!examAttempt || !examMeta) return;
    const timer = window.setInterval(() => setRemainingSeconds((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [examAttempt?.id, examMeta?.id]);

  useEffect(() => {
    if (examAttempt && examMeta && remainingSeconds === 0) {
      void submitExam(true);
    }
  }, [remainingSeconds, examAttempt?.id, examMeta?.id]);

  const openCv = async (application: Application) => {
    if (!application.cv_url) return;
    try {
      if (application.cv_url.startsWith('http://') || application.cv_url.startsWith('https://')) { window.open(application.cv_url, '_blank', 'noopener,noreferrer'); return; }
      const { data, error } = await supabase.storage.from('employment-cvs').createSignedUrl(application.cv_url, 300);
      if (error) throw error;
      if (data?.signedUrl) window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (error: any) { showToast(error?.message || 'Não foi possível abrir o CV.', 'error'); }
  };

  const submitJobReport = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!reportJob) return;
    setSaving(true);
    try {
      const { error } = await supabase.from('employment_job_reports').insert({ job_id: reportJob.id, reporter_id: user.id, reason: reportReason, description: reportDescription.trim() });
      if (error) throw error;
      showToast('Denúncia enviada para análise da KONECTA.', 'success');
      setReportJob(null); setReportDescription(''); setReportReason('fake_job');
    } catch (error: any) { showToast(error?.message || 'Não foi possível enviar a denúncia.', 'error'); }
    finally { setSaving(false); }
  };

  const updateJobReport = async (id: string, status: 'reviewed' | 'dismissed') => {
    setSaving(true);
    try {
      const { error } = await supabase.from('employment_job_reports').update({ status, reviewed_by: user.id, reviewed_at: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
      showToast('Denúncia atualizada.', 'success');
      await refresh();
    } catch (error: any) { showToast(error?.message || 'Não foi possível atualizar a denúncia.', 'error'); }
    finally { setSaving(false); }
  };

  const changeStatus = async (application: Application, status: EmploymentStatus) => {
    setSaving(true);
    try {
      const { error } = await employmentService.setApplicationStatus(application.id, status);
      if (error) throw error;
      showToast(status === 'hired' ? 'Contratação confirmada. O candidato foi notificado.' : 'Estado atualizado. O candidato foi notificado.', 'success');
      await refresh();
    } catch (error: any) {
      showToast(error?.message || 'Não foi possível atualizar a candidatura.', 'error');
    } finally { setSaving(false); }
  };

  if (!user) return <div className="max-w-xl mx-auto px-5 py-20 text-center"><BriefcaseBusiness className="mx-auto mb-4 text-[#0A66F0]" size={42}/><h1 className="text-2xl font-extrabold text-slate-900">KONECTA Empregos</h1><p className="text-sm text-slate-500 my-3">Encontra oportunidades ou gere o recrutamento da tua empresa.</p><button onClick={onOpenAuth} className="rounded-xl bg-[#0A66F0] px-6 py-3 text-white font-bold">Iniciar sessão</button></div>;

  const activeExam = Boolean(examAttempt && examMeta);

  return (
    <div className="min-h-screen bg-[#F5F8FC] pb-24">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-10">
        <header className="relative mb-7 overflow-hidden rounded-[28px] bg-[#0A66F0] p-5 text-white shadow-sm sm:p-8">
          <div className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full border-[30px] border-white/10"/>
          <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl"><div className="flex items-center gap-2 text-xs font-black uppercase tracking-[.18em] text-blue-100"><BriefcaseBusiness size={16}/> KONECTA · Carreiras</div><h1 className="mt-3 text-3xl font-black leading-tight tracking-tight sm:text-4xl">O próximo passo da tua carreira começa aqui.</h1><p className="mt-3 max-w-xl text-sm leading-6 text-blue-50 sm:text-base">Descobre oportunidades em organizações angolanas, candidata-te com o teu CV e acompanha cada etapa do recrutamento.</p><div className="mt-5 flex flex-wrap items-center gap-3"><span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-xs font-bold"><BadgeCheck size={15}/> Empresas verificadas</span><button type="button" onClick={()=>setTab('employer')} className="min-h-10 rounded-xl bg-white px-4 py-2 text-xs font-black text-[#0A66F0] hover:bg-blue-50">Área empresarial</button></div></div>
            <div className="grid grid-cols-3 gap-2 sm:gap-3"><div className="rounded-2xl bg-white/12 px-3 py-3 sm:px-4"><div className="text-xl font-black sm:text-2xl">{jobs.length}</div><div className="text-[10px] text-blue-100 sm:text-xs">Vagas abertas</div></div><div className="rounded-2xl bg-white/12 px-3 py-3 sm:px-4"><div className="text-xl font-black sm:text-2xl">{organizations.length}</div><div className="text-[10px] text-blue-100 sm:text-xs">Organizações</div></div><div className="rounded-2xl bg-white/12 px-3 py-3 sm:px-4"><div className="text-xl font-black sm:text-2xl">{myApps.length}</div><div className="text-[10px] text-blue-100 sm:text-xs">Candidaturas</div></div></div>
          </div>
        </header>

        {activeExam ? (
          <section className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
            <button onClick={() => { setExamAttempt(null); setExamMeta(null); }} className="mb-5 inline-flex items-center gap-2 text-sm font-bold text-[#0A66F0]"><ArrowLeft size={16}/> Voltar</button>
            <div className="mb-5"><p className="text-xs font-bold uppercase tracking-wider text-[#0A66F0]">Exame online</p><h2 className="mt-1 text-2xl font-extrabold text-slate-900">{examMeta.title}</h2><p className="mt-2 text-sm text-slate-500">{examMeta.instructions}</p><p className="mt-2 flex items-center gap-2 text-xs text-slate-500"><Clock3 size={14}/> {Math.floor(remainingSeconds/60)}:{String(remainingSeconds%60).padStart(2,'0')} restantes · Nota mínima {examMeta.passing_score}%</p></div>
            <div className="space-y-5">{examQuestions.map((q, index) => <div key={q.id} className="rounded-2xl border border-slate-200 p-4"><p className="text-xs font-bold text-[#0A66F0]">PERGUNTA {index + 1} · {q.points} {q.points === 1 ? 'ponto' : 'pontos'}</p><h3 className="mt-2 font-bold text-slate-900">{q.prompt}</h3>{q.question_type === 'short_answer' ? <textarea value={answers[q.id] || ''} onChange={(e) => setAnswers(v => ({...v,[q.id]:e.target.value}))} onBlur={() => { if (examAttempt?.id && answers[q.id] !== undefined) void employmentService.saveAnswer(examAttempt.id, q.id, answers[q.id]); }} rows={4} className="mt-3 w-full rounded-xl border border-slate-200 p-3 text-sm" placeholder="Escreve a tua resposta..."/> : <div className="mt-3 grid gap-2">{(q.options || []).map((option: string, i: number) => <button key={i} onClick={() => saveLiveAnswer(q.id, i)} className={`rounded-xl border px-4 py-3 text-left text-sm transition ${answers[q.id] === i ? 'border-[#0A66F0] bg-blue-50 text-[#0A66F0] font-bold' : 'border-slate-200 hover:border-blue-300'}`}>{option}</button>)}</div>}</div>)}</div>
            <button disabled={saving || !examQuestions.length} onClick={submitExam} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#0A66F0] px-5 py-3.5 font-bold text-white disabled:opacity-50">{saving ? <Loader2 className="animate-spin" size={18}/> : <Send size={17}/>} Submeter teste</button>
          </section>
        ) : (
          <>
            <div className="mb-5 flex flex-wrap gap-2">
              {([['jobs','Vagas',BriefcaseBusiness],['applications','Minhas candidaturas',FileText],['employer','Painel empresarial',Building2],...(isAdmin?[['admin','Denúncias',ShieldCheck] as const]:[])] as const).map(([id,label,Icon]) => <button key={id} onClick={() => setTab(id)} className={`inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold transition ${tab===id?'bg-[#0A66F0] text-white shadow-sm':'bg-white text-slate-600 border border-slate-200 hover:border-blue-300'}`}><Icon size={16}/>{label}</button>)}
            </div>

            {tab === 'jobs' && <section>
              <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_220px]">
                <div className="relative"><Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Pesquisar profissão, empresa ou competência..." className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-[#0A66F0]"/></div>
                <div className="relative"><MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17}/><input value={locationFilter} onChange={e=>setLocationFilter(e.target.value)} placeholder="Província ou município" className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-[#0A66F0]"/></div>
              </div>
              <div className="mb-4 flex flex-wrap gap-2">{([['all','Todas'],['onsite','Presencial'],['hybrid','Híbrido'],['remote','Remoto']] as const).map(([id,label])=><button key={id} type="button" onClick={()=>setWorkModeFilter(id)} className={`min-h-10 rounded-full px-4 text-xs font-extrabold transition ${workModeFilter===id?'bg-blue-50 text-[#0A66F0] ring-1 ring-blue-200':'bg-white text-slate-600 border border-slate-200 hover:border-blue-200'}`}>{label}</button>)}</div>
              <div className="mb-3 flex items-center justify-between"><p className="text-sm font-bold text-slate-700">{filteredJobs.length} oportunidades disponíveis</p><span className="text-xs text-slate-400">Angola · AOA</span></div>
              {filteredJobs.length===0 ? <EmptyState title="Ainda não há vagas disponíveis" body="As novas oportunidades publicadas por empresas verificadas vão aparecer aqui."/> : <div className="grid gap-3 lg:grid-cols-2">{filteredJobs.map(job=><article key={job.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,.03)] transition hover:border-blue-200 hover:shadow-sm sm:p-5"><div className="flex items-start gap-3"><div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-blue-50 text-[#0A66F0]">{job.organizations?.logo_url?<img src={job.organizations.logo_url} alt="" className="h-full w-full rounded-2xl object-cover"/>:<Building2 size={23}/>}</div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-1.5"><h2 className="font-extrabold text-slate-900">{job.title}</h2><BadgeCheck size={15} className="text-[#0A66F0]"/></div><p className="mt-0.5 text-sm text-slate-500">{job.organizations?.name || 'Empresa verificada'}</p></div></div><p className="mt-3 line-clamp-3 text-sm leading-6 text-slate-600">{job.description}</p><div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium text-slate-500"><span className="inline-flex items-center gap-1"><MapPin size={13}/>{job.location}</span><span className="inline-flex items-center gap-1"><Laptop size={13}/>{job.work_mode==='remote'?'Remoto':job.work_mode==='hybrid'?'Híbrido':'Presencial'}</span><span className="inline-flex items-center gap-1"><Clock3 size={13}/>{job.employment_type==='full_time'?'Tempo inteiro':job.employment_type==='part_time'?'Meio período':job.employment_type==='internship'?'Estágio':job.employment_type==='contract'?'Contrato':'Temporário'}</span></div><div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3"><span className="text-xs font-bold text-slate-600">{job.salary_min||job.salary_max? `${job.salary_min||'—'} – ${job.salary_max||'—'} ${job.salary_currency}`:'Salário a negociar'}</span><button onClick={()=>setSelectedJob(job)} className="inline-flex items-center gap-1 text-sm font-extrabold text-[#0A66F0]">Ver vaga <ChevronRight size={16}/></button></div></article>)}</div>}
            </section>}

            {tab === 'applications' && <section className="space-y-3"><div className="mb-2"><h2 className="text-xl font-extrabold text-slate-900">As tuas candidaturas</h2><p className="text-sm text-slate-500">Acompanha o processo de seleção e os testes pedidos pelas empresas.</p></div>{myApps.length===0?<EmptyState title="Ainda não te candidataste" body="Quando enviares uma candidatura, poderás acompanhar aqui o seu estado."/>:myApps.map(app=><article key={app.id} className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-extrabold text-slate-900">{app.employment_jobs?.title || 'Vaga'}</h3><p className="mt-1 text-sm text-slate-500">{app.employment_jobs?.organizations?.name || 'Empresa'} · {app.employment_jobs?.location}</p></div><span className={`rounded-full px-3 py-1 text-xs font-bold ${statusStyles[app.status]||'bg-slate-100 text-slate-600'}`}>{statusLabels[app.status]||app.status}</span></div>{app.status==='exam_pending' && examForJob(app.employment_jobs) && <button onClick={()=>openExam(app)} disabled={saving} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#0A66F0] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"><ClipboardCheck size={16}/> Realizar exame online</button>}{app.status==='exam_completed'&&examForJob(app.employment_jobs)?.reveal_score&&app.employment_exam_attempts?.length>0&&<p className="mt-3 text-sm font-semibold text-blue-700">Resultado do teste: {app.employment_exam_attempts[0].score!==null&&app.employment_exam_attempts[0].max_score!==null?`${app.employment_exam_attempts[0].score}/${app.employment_exam_attempts[0].max_score} pontos · ${app.employment_exam_attempts[0].passed?'Aprovado no teste':'Não atingiu a nota mínima'}`:'Respostas recebidas. A empresa fará a avaliação manual.'}</p>}{app.employment_application_events?.length>0&&<details className="mt-3"><summary className="cursor-pointer text-xs font-bold text-slate-600">Ver histórico do processo</summary><ol className="mt-2 space-y-2 border-l-2 border-blue-100 pl-3">{app.employment_application_events.map((event:any)=><li key={event.id} className="text-xs text-slate-500"><b className="text-slate-700">{statusLabels[event.new_status]||event.new_status}</b> · {new Date(event.created_at).toLocaleString('pt-AO')}{event.note&&<p>{event.note}</p>}</li>)}</ol></details>}{app.status==='approved'&&<p className="mt-3 text-sm text-emerald-700">A tua candidatura foi aprovada. A contratação será confirmada pela empresa.</p>}{app.status==='hired'&&<p className="mt-3 text-sm font-bold text-emerald-700">Parabéns! A contratação foi confirmada.</p>}</article>)}</section>}

            {tab === 'admin' && isAdmin && <section><div className="mb-4"><h2 className="text-xl font-extrabold text-slate-900">Denúncias de vagas</h2><p className="text-sm text-slate-500">Analisa suspeitas de fraude, vagas falsas e práticas abusivas.</p></div>{jobReports.length===0?<EmptyState title="Sem denúncias pendentes" body="As denúncias recebidas aparecerão aqui para revisão da equipa KONECTA."/>:<div className="space-y-3">{jobReports.map(report=><article key={report.id} className="rounded-2xl border border-slate-200 bg-white p-4"><div className="flex items-start justify-between gap-3"><div><h3 className="font-extrabold text-slate-900">{report.employment_jobs?.title||'Vaga'}</h3><p className="text-xs text-slate-500">{report.employment_jobs?.organizations?.name||'Empresa'} · {new Date(report.created_at).toLocaleDateString('pt-AO')}</p></div><span className={`rounded-full px-3 py-1 text-xs font-bold ${report.status==='pending'?'bg-amber-50 text-amber-700':'bg-slate-100 text-slate-600'}`}>{report.status==='pending'?'Pendente':report.status==='reviewed'?'Analisada':'Arquivada'}</span></div><p className="mt-2 text-sm font-semibold text-rose-700">{reportReasonLabels[report.reason] || 'Outro motivo'}</p>{report.description&&<p className="mt-1 text-sm text-slate-600">{report.description}</p>}{report.status==='pending'&&<div className="mt-3 flex gap-2"><button onClick={()=>updateJobReport(report.id,'reviewed')} disabled={saving} className="rounded-lg bg-[#0A66F0] px-3 py-2 text-xs font-bold text-white">Marcar analisada</button><button onClick={()=>updateJobReport(report.id,'dismissed')} disabled={saving} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600">Arquivar</button></div>}</article>)}</div>}</section>}

            {tab === 'employer' && <section>
              <div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-extrabold text-slate-900">Gestão de recrutamento</h2><p className="text-sm text-slate-500">Publica vagas, cria exames e avalia candidatos.</p></div><button onClick={()=>setShowJobForm(true)} disabled={!organizations.some((o:any)=>o.verification_status==='verified')} className="inline-flex items-center gap-2 rounded-xl bg-[#0A66F0] px-4 py-2.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40"><Plus size={17}/> Publicar vaga</button></div>
              {organizations.length===0?<EmptyState title="Ainda não geres uma organização" body="Cria uma organização na KONECTA e solicita a verificação para poderes publicar vagas."/>:!organizations.some((o:any)=>o.verification_status==='verified')?<EmptyState title="Verificação empresarial necessária" body="Só empresas verificadas podem publicar oportunidades. Conclui a verificação da tua organização para ativar o recrutamento."/>:null}
              <div className="mb-5 grid gap-3 sm:grid-cols-3"><Stat label="Vagas" value={employerJobs.length}/><Stat label="Candidaturas" value={employerApps.length}/><Stat label="Em avaliação" value={employerApps.filter(a=>['sent','exam_pending','exam_completed','under_review'].includes(a.status)).length}/></div>
              {employerJobs.length===0?<EmptyState title="Ainda não publicaste vagas" body="As tuas oportunidades e respetivas candidaturas serão geridas aqui."/>:<div className="space-y-3">{employerJobs.map(job=><article key={job.id} className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-extrabold text-slate-900">{job.title}</h3><p className="mt-1 text-xs text-slate-500">{job.organizations?.name} · {job.location} · {job.status==='published'?'Publicada':job.status}</p></div><button onClick={()=>setShowExamForm(job)} disabled={Boolean(examForJob(job))} className="rounded-xl border border-blue-200 px-3 py-2 text-xs font-bold text-[#0A66F0] disabled:opacity-40">{examForJob(job)?'Exame criado':'Criar exame'}</button></div><div className="mt-4 space-y-2">{employerApps.filter(a=>a.job_id===job.id).length===0?<p className="text-xs text-slate-400">Ainda sem candidaturas.</p>:employerApps.filter(a=>a.job_id===job.id).map(app=><div key={app.id} className="rounded-xl bg-slate-50 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm font-bold text-slate-800">{candidateProfiles[app.candidate_id]?.display_name||candidateProfiles[app.candidate_id]?.username||'Candidato KONECTA'}</p><p className="text-[11px] text-slate-500">{candidateProfiles[app.candidate_id]?.province||'Angola'} · {new Date(app.applied_at).toLocaleDateString('pt-AO')}</p></div><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${statusStyles[app.status]||'bg-slate-100 text-slate-600'}`}>{statusLabels[app.status]}</span></div>{app.cv_url&&<button type="button" onClick={()=>openCv(app)} className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-[#0A66F0]"><FileText size={13}/> Abrir CV <ExternalLink size={12}/></button>}{app.cover_letter&&<p className="mt-2 text-xs leading-5 text-slate-600">{app.cover_letter}</p>}{app.employment_application_events?.length>0&&<details className="mt-2"><summary className="cursor-pointer text-[11px] font-bold text-slate-500">Histórico de decisões</summary><ol className="mt-2 space-y-1 border-l-2 border-blue-100 pl-3">{app.employment_application_events.map((event:any)=><li key={event.id} className="text-[11px] text-slate-500"><b className="text-slate-700">{statusLabels[event.new_status]||event.new_status}</b> · {new Date(event.created_at).toLocaleString('pt-AO')}</li>)}</ol></details>}{employerAttempts.filter(a=>a.application_id===app.id&&a.status!=='in_progress').map(attempt=><div key={attempt.id} className="mt-3 rounded-lg border border-blue-100 bg-blue-50/70 p-3"><p className="text-xs font-extrabold text-blue-900">Resultado do exame {attempt.score!==null&&attempt.max_score!==null?`· ${attempt.score}/${attempt.max_score} pontos`: '· avaliação escrita pendente'}</p>{attempt.passed!==null&&<p className="mt-1 text-[11px] font-semibold text-blue-800">{attempt.passed?'Atingiu a nota mínima':'Não atingiu a nota mínima'}</p>}{(attempt.employment_exam_answers||[]).filter((a:any)=>a.employment_questions?.question_type==='short_answer').map((a:any)=><p key={a.question_id} className="mt-2 text-xs text-slate-700"><b>{a.employment_questions?.prompt}</b><br/>{String(a.answer||'')}</p>)}</div>)}<div className="mt-3 flex flex-wrap gap-2">{[['under_review','Em avaliação'],['interview','Convidar para entrevista'],['approved','Aprovar'],['rejected','Rejeitar'],['hired','Confirmar contratação']].filter(([s])=>app.status!=='hired'&&app.status!=='rejected'&&s!==app.status&&(s!=='hired'||app.status==='approved')&&(s!=='approved'||['exam_completed','under_review','interview'].includes(app.status))).map(([s,label])=><button key={s} disabled={saving} onClick={()=>changeStatus(app,s as EmploymentStatus)} className={`rounded-lg px-2.5 py-2 text-[10px] font-bold disabled:opacity-50 ${s==='hired'?'bg-emerald-600 text-white':s==='rejected'?'bg-rose-50 text-rose-700':'bg-white border border-slate-200 text-slate-700 hover:border-blue-300'}`}>{label}</button>)}</div></div>)}</div></article>)}</div>}
            </section>}
          </>
        )}
      </div>

      {selectedJob && <Modal title={selectedJob.title} onClose={()=>setSelectedJob(null)}><p className="text-sm font-semibold text-slate-600">{selectedJob.organizations?.name}</p><div className="my-3 flex flex-wrap gap-3 text-xs text-slate-500"><span>{selectedJob.location}</span><span>{selectedJob.work_mode==='remote'?'Remoto':selectedJob.work_mode==='hybrid'?'Híbrido':'Presencial'}</span><span>{selectedJob.positions} vaga(s)</span></div><p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{selectedJob.description}</p>{selectedJob.requirements?.length>0&&<div className="mt-4"><h4 className="font-bold text-slate-900">Requisitos</h4><ul className="mt-2 list-disc pl-5 text-sm text-slate-600">{selectedJob.requirements.map((r:string,i:number)=><li key={i}>{r}</li>)}</ul></div>}<button onClick={()=>{setApplyJob(selectedJob);setSelectedJob(null);}} className="mt-5 w-full rounded-xl bg-[#0A66F0] py-3 font-bold text-white">Candidatar-me</button><button onClick={()=>{setReportJob(selectedJob);setSelectedJob(null);}} className="mt-2 w-full rounded-xl border border-rose-200 py-2.5 text-sm font-bold text-rose-600">Denunciar esta vaga</button></Modal>}

      {reportJob && <Modal title="Denunciar vaga" onClose={()=>setReportJob(null)}><form onSubmit={submitJobReport} className="space-y-3"><p className="text-sm text-slate-500">A denúncia será analisada pela equipa KONECTA. Não partilharemos a tua identidade com a empresa denunciada.</p><Field label="Motivo"><select value={reportReason} onChange={e=>setReportReason(e.target.value)} className="w-full rounded-xl border border-slate-200 p-3 text-sm"><option value="fake_job">Vaga falsa ou empresa inexistente</option><option value="scam">Fraude ou pedido de pagamento</option><option value="misleading">Informação enganosa</option><option value="discrimination">Discriminação</option><option value="other">Outro motivo</option></select></Field><Field label="Detalhes (opcional)"><textarea rows={4} maxLength={3000} value={reportDescription} onChange={e=>setReportDescription(e.target.value)} className="w-full rounded-xl border border-slate-200 p-3 text-sm" placeholder="Explica o que encontraste..."/></Field><button disabled={saving} className="w-full rounded-xl bg-rose-600 py-3 font-bold text-white disabled:opacity-50">Enviar denúncia</button></form></Modal>}

      {applyJob && <Modal title="Enviar candidatura" onClose={()=>setApplyJob(null)}><form onSubmit={submitApplication} className="space-y-3"><p className="text-sm text-slate-500">A candidatura para <b>{applyJob.title}</b> será enviada à empresa responsável.</p><label className="block text-xs font-bold text-slate-700">Carta de apresentação<textarea value={coverLetter} onChange={e=>setCoverLetter(e.target.value)} rows={4} maxLength={4000} className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm" placeholder="Fala brevemente sobre a tua experiência e motivação."/></label><label className="block text-xs font-bold text-slate-700">Carregar CV em PDF (máx. 10 MB)<input type="file" accept="application/pdf,.pdf" onChange={e=>setCvFile(e.target.files?.[0] || null)} className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm"/></label><label className="block text-xs font-bold text-slate-700">Ou link do CV / portefólio<input value={cvUrl} onChange={e=>setCvUrl(e.target.value)} type="url" className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm" placeholder="https://..."/></label><label className="flex items-start gap-2 text-xs text-slate-600"><input type="checkbox" checked={cvConsent} onChange={e=>setCvConsent(e.target.checked)} className="mt-0.5 accent-[#0A66F0]"/><span>Autorizo a partilha dos dados desta candidatura e do CV com a empresa responsável pela vaga.</span></label><button disabled={saving||!cvConsent} className="w-full rounded-xl bg-[#0A66F0] py-3 font-bold text-white disabled:opacity-50">{saving?'A enviar...':'Enviar candidatura'}</button></form></Modal>}

      {showJobForm && <Modal title="Publicar uma vaga" onClose={()=>setShowJobForm(false)}><form onSubmit={createJob} className="space-y-3"><Field label="Empresa"><select required value={jobForm.organization_id} onChange={e=>setJobForm(v=>({...v,organization_id:e.target.value}))} className="w-full rounded-xl border border-slate-200 p-3 text-sm"><option value="">Selecionar empresa verificada</option>{organizations.filter((o:any)=>o.verification_status==='verified').map((o:any)=><option key={o.id} value={o.id}>{o.name}</option>)}</select></Field><Field label="Título da vaga"><input required value={jobForm.title} onChange={e=>setJobForm(v=>({...v,title:e.target.value}))} className="w-full rounded-xl border border-slate-200 p-3 text-sm" placeholder="Ex.: Técnico de informática"/></Field><div className="grid grid-cols-2 gap-3"><Field label="Área"><input value={jobForm.category} onChange={e=>setJobForm(v=>({...v,category:e.target.value}))} className="w-full rounded-xl border border-slate-200 p-3 text-sm"/></Field><Field label="Localização"><input value={jobForm.location} onChange={e=>setJobForm(v=>({...v,location:e.target.value}))} className="w-full rounded-xl border border-slate-200 p-3 text-sm"/></Field><Field label="Regime"><select value={jobForm.work_mode} onChange={e=>setJobForm(v=>({...v,work_mode:e.target.value}))} className="w-full rounded-xl border border-slate-200 p-3 text-sm"><option value="onsite">Presencial</option><option value="hybrid">Híbrido</option><option value="remote">Remoto</option></select></Field><Field label="Tipo de contrato"><select value={jobForm.employment_type} onChange={e=>setJobForm(v=>({...v,employment_type:e.target.value}))} className="w-full rounded-xl border border-slate-200 p-3 text-sm"><option value="full_time">Tempo inteiro</option><option value="part_time">Meio período</option><option value="contract">Contrato</option><option value="internship">Estágio</option><option value="temporary">Temporário</option></select></Field><Field label="Salário mínimo (AOA)"><input type="number" min="0" value={jobForm.salary_min} onChange={e=>setJobForm(v=>({...v,salary_min:e.target.value}))} className="w-full rounded-xl border border-slate-200 p-3 text-sm"/></Field><Field label="Salário máximo (AOA)"><input type="number" min="0" value={jobForm.salary_max} onChange={e=>setJobForm(v=>({...v,salary_max:e.target.value}))} className="w-full rounded-xl border border-slate-200 p-3 text-sm"/></Field></div><Field label="Descrição e responsabilidades"><textarea required minLength={20} rows={5} value={jobForm.description} onChange={e=>setJobForm(v=>({...v,description:e.target.value}))} className="w-full rounded-xl border border-slate-200 p-3 text-sm" placeholder="Descreve a função, responsabilidades e perfil procurado."/></Field><Field label="Requisitos (um por linha)"><textarea rows={3} value={jobForm.requirements} onChange={e=>setJobForm(v=>({...v,requirements:e.target.value}))} className="w-full rounded-xl border border-slate-200 p-3 text-sm" placeholder="Experiência na área&#10;Conhecimentos de informática"/></Field><Field label="Número de vagas"><input type="number" min="1" max="500" value={jobForm.positions} onChange={e=>setJobForm(v=>({...v,positions:e.target.value}))} className="w-full rounded-xl border border-slate-200 p-3 text-sm"/></Field><Field label="Data limite para candidaturas"><input type="date" value={jobForm.application_deadline} onChange={e=>setJobForm(v=>({...v,application_deadline:e.target.value}))} className="w-full rounded-xl border border-slate-200 p-3 text-sm"/></Field><button disabled={saving} className="w-full rounded-xl bg-[#0A66F0] py-3 font-bold text-white disabled:opacity-50">{saving?'A publicar...':'Publicar vaga'}</button></form></Modal>}

      {showExamForm && <Modal title={`Criar exame · ${showExamForm.title}`} onClose={()=>setShowExamForm(null)}><form onSubmit={createExam} className="space-y-3"><Field label="Nome do teste"><input value={examForm.title} onChange={e=>setExamForm(v=>({...v,title:e.target.value}))} className="w-full rounded-xl border border-slate-200 p-3 text-sm"/></Field><Field label="Instruções"><textarea rows={2} value={examForm.instructions} onChange={e=>setExamForm(v=>({...v,instructions:e.target.value}))} className="w-full rounded-xl border border-slate-200 p-3 text-sm"/></Field><div className="grid grid-cols-3 gap-2"><Field label="Minutos"><input type="number" min="1" max="240" value={examForm.duration_minutes} onChange={e=>setExamForm(v=>({...v,duration_minutes:e.target.value}))} className="w-full rounded-xl border border-slate-200 p-2 text-sm"/></Field><Field label="Nota mínima %"><input type="number" min="0" max="100" value={examForm.passing_score} onChange={e=>setExamForm(v=>({...v,passing_score:e.target.value}))} className="w-full rounded-xl border border-slate-200 p-2 text-sm"/></Field><Field label="Tentativas"><input type="number" min="1" max="5" value={examForm.max_attempts} onChange={e=>setExamForm(v=>({...v,max_attempts:e.target.value}))} className="w-full rounded-xl border border-slate-200 p-2 text-sm"/></Field></div><div className="flex items-center justify-between"><h3 className="font-extrabold text-slate-900">Perguntas</h3><button type="button" onClick={()=>setQuestionDrafts(v=>[...v,{question_type:'multiple_choice',prompt:'',options:['','','',''],correct_answer:0,points:1}])} className="text-xs font-bold text-[#0A66F0]">+ Adicionar pergunta</button></div>{questionDrafts.map((q,i)=><div key={i} className="rounded-xl border border-slate-200 p-3"><div className="mb-2 flex items-center justify-between"><span className="text-xs font-bold text-[#0A66F0]">Pergunta {i+1}</span><button type="button" onClick={()=>setQuestionDrafts(v=>v.length>1?v.filter((_,j)=>j!==i):v)} className="text-xs text-rose-600">Remover</button></div><Field label="Tipo"><select value={q.question_type} onChange={e=>setQuestionDrafts(v=>v.map((item,j)=>j===i?{...item,question_type:e.target.value as QuestionDraft['question_type'],correct_answer:e.target.value==='true_false'?0:null}:item))} className="w-full rounded-xl border border-slate-200 p-2 text-sm"><option value="multiple_choice">Escolha múltipla</option><option value="true_false">Verdadeiro ou falso</option><option value="short_answer">Resposta escrita (avaliação manual)</option></select></Field><Field label="Pergunta"><textarea value={q.prompt} onChange={e=>setQuestionDrafts(v=>v.map((item,j)=>j===i?{...item,prompt:e.target.value}:item))} rows={2} className="w-full rounded-xl border border-slate-200 p-2 text-sm"/></Field>{q.question_type==='multiple_choice'&&<div className="space-y-2">{q.options.map((opt,k)=><div key={k} className="flex items-center gap-2"><input type="radio" name={`correct-${i}`} checked={q.correct_answer===k} onChange={()=>setQuestionDrafts(v=>v.map((item,j)=>j===i?{...item,correct_answer:k}:item))} aria-label={`Marcar opção ${k+1} como correta`} className="accent-[#0A66F0]"/><input value={opt} onChange={e=>setQuestionDrafts(v=>v.map((item,j)=>j===i?{...item,options:item.options.map((x,l)=>l===k?e.target.value:x)}:item))} placeholder={`Opção ${k+1}`} className="min-w-0 flex-1 rounded-lg border border-slate-200 p-2 text-xs"/></div>)}</div>}{q.question_type==='true_false'&&<Field label="Resposta correta"><select value={q.correct_answer} onChange={e=>setQuestionDrafts(v=>v.map((item,j)=>j===i?{...item,correct_answer:Number(e.target.value)}:item))} className="w-full rounded-xl border border-slate-200 p-2 text-sm"><option value="0">Verdadeiro</option><option value="1">Falso</option></select></Field>}<Field label="Pontuação"><input type="number" min="1" max="100" value={q.points} onChange={e=>setQuestionDrafts(v=>v.map((item,j)=>j===i?{...item,points:Number(e.target.value)}:item))} className="w-24 rounded-xl border border-slate-200 p-2 text-sm"/></Field></div>)}<button disabled={saving} className="w-full rounded-xl bg-[#0A66F0] py-3 font-bold text-white disabled:opacity-50">{saving?'A publicar...':'Publicar exame'}</button></form></Modal>}

      {loading && <div className="fixed bottom-20 right-4 rounded-full bg-white p-3 shadow-lg"><Loader2 size={18} className="animate-spin text-[#0A66F0]"/></div>}
    </div>
  );
};

const EmptyState = ({title,body}:{title:string;body:string}) => <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center"><BriefcaseBusiness size={30} className="mx-auto text-slate-300"/><h3 className="mt-3 font-extrabold text-slate-800">{title}</h3><p className="mx-auto mt-1 max-w-md text-sm text-slate-500">{body}</p></div>;
const Stat = ({label,value}:{label:string;value:number}) => <div className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-xs font-semibold text-slate-500">{label}</p><p className="mt-1 text-2xl font-extrabold text-slate-900">{value}</p></div>;
const Field = ({label,children}:{label:string;children:React.ReactNode}) => <label className="block space-y-1 text-xs font-bold text-slate-700">{label}{children}</label>;
const Modal = ({title,children,onClose}:{title:string;children:React.ReactNode;onClose:()=>void}) => <div className="fixed inset-0 z-[150] flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-sm sm:items-center sm:p-4"><motion.div initial={{opacity:0,y:20,scale:.98}} animate={{opacity:1,y:0,scale:1}} className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-6"><div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-lg font-extrabold text-slate-900">{title}</h2><button type="button" onClick={onClose} aria-label="Fechar" className="rounded-full bg-slate-100 px-3 py-2 text-sm font-bold text-slate-600">✕</button></div>{children}</motion.div></div>;
