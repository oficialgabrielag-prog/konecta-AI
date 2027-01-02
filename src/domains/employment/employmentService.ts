import { supabase } from '../../lib/supabaseClient';

export type EmploymentStatus = 'sent' | 'exam_pending' | 'exam_completed' | 'under_review' | 'interview' | 'approved' | 'rejected' | 'hired';

export const employmentService = {
  async listJobs() {
    return supabase.from('employment_jobs')
      .select('*, organizations(name, logo_url), employment_exams(id, title, duration_minutes, passing_score, is_required)')
      .eq('status', 'published')
      .order('created_at', { ascending: false });
  },
  async listEmployerOrganizations(userId: string) {
    const [owned, memberships] = await Promise.all([
      supabase.from('organizations').select('id,name,logo_url,verification_status,verified_until,status').eq('owner_id', userId).eq('status', 'active'),
      supabase.from('organization_members').select('organization_id, member_role, membership_status, organizations(id,name,logo_url,verification_status,verified_until,status)')
        .eq('user_id', userId).eq('membership_status', 'active').in('member_role', ['owner','admin','manager'])
    ]);
    const list = [...(owned.data || []), ...(memberships.data || []).map((m: any) => m.organizations).filter(Boolean)];
    return { data: Array.from(new Map(list.map((o: any) => [o.id, o])).values()), error: owned.error || memberships.error };
  },
  async createJob(payload: Record<string, any>) {
    return supabase.from('employment_jobs').insert(payload).select('*').single();
  },
  async createExam(jobId: string, userId: string, exam: Record<string, any>, questions: Record<string, any>[]) {
    const created = await supabase.from('employment_exams').insert({ job_id: jobId, created_by: userId, ...exam, status: 'draft' }).select('id').single();
    if (created.error || !created.data) return { data: null, error: created.error };
    const inserted = await supabase.from('employment_questions').insert(
      questions.map((q, index) => ({ ...q, exam_id: created.data.id, position: index }))
    );
    if (inserted.error) {
      await supabase.from('employment_exams').delete().eq('id', created.data.id);
      return { data: null, error: inserted.error };
    }
    const published = await supabase.from('employment_exams')
      .update({ status: 'published', updated_at: new Date().toISOString() })
      .eq('id', created.data.id).select('id').single();
    if (published.error) {
      await supabase.from('employment_exams').delete().eq('id', created.data.id);
      return { data: null, error: published.error };
    }
    return { data: published.data, error: null };
  },
  async apply(payload: Record<string, any>) {
    return supabase.from('employment_applications').insert(payload).select('*').single();
  },
  async setApplicationStatus(id: string, status: EmploymentStatus, employerNote?: string) {
    return supabase.from('employment_applications')
      .update({ status, employer_note: employerNote || null, updated_at: new Date().toISOString() })
      .eq('id', id).select('*').single();
  },
  async startAttempt(examId: string, applicationId: string, candidateId: string, attemptNumber: number) {
    return supabase.from('employment_exam_attempts')
      .insert({ exam_id: examId, application_id: applicationId, candidate_id: candidateId, attempt_number: attemptNumber, status: 'in_progress' })
      .select('*').single();
  },
  async saveAnswer(attemptId: string, questionId: string, answer: unknown) {
    return supabase.from('employment_exam_answers').upsert(
      { attempt_id: attemptId, question_id: questionId, answer },
      { onConflict: 'attempt_id,question_id' }
    );
  },
  async submitAttempt(attemptId: string) {
    return supabase.from('employment_exam_attempts')
      .update({ status: 'submitted', submitted_at: new Date().toISOString() })
      .eq('id', attemptId).select('*').single();
  }
};
