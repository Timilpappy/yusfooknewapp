import React, { useCallback, useEffect, useState } from 'react';
import { Check, Plus, Wallet } from 'lucide-react';
import {
  Button,
  Card,
  CardContent,
  EmptyState,
  FieldLabel,
  Input,
  Modal,
  SelectField,
  SkeletonRows,
  StatusText,
  useToast,
} from '../../components/ui/Primitives';
import { formatDate, formatNaira, toISODate } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import type { Circle, CircleMember, Contribution } from '../../types/database';

export function ContributionsPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [contributions, setContributions] = useState<Contribution[]>([]);
  const [circles, setCircles] = useState<Circle[]>([]);
  const [members, setMembers] = useState<CircleMember[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [circleFilter, setCircleFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    circle_id: '',
    member_id: '',
    amount: '',
    contribution_date: toISODate(),
    status: 'completed',
  });

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: ctData }, { data: cData }, { data: mData }] = await Promise.all([
      supabase
        .from('contributions')
        .select('*, member:circle_members(*), circle:circles(*)')
        .order('contribution_date', { ascending: false }),
      supabase.from('circles').select('*').order('name'),
      supabase.from('circle_members').select('*').order('full_name'),
    ]);
    setContributions((ctData as Contribution[]) || []);
    setCircles((cData as Circle[]) || []);
    setMembers((mData as CircleMember[]) || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCircleChange = (circleId: string) => {
    const circle = circles.find((c) => c.id === circleId);
    setForm({
      ...form,
      circle_id: circleId,
      member_id: '',
      amount: circle ? String(circle.contribution_amount) : form.amount,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase.from('contributions').insert({
      circle_id: form.circle_id,
      member_id: form.member_id,
      amount: Number(form.amount) || 0,
      contribution_date: form.contribution_date,
      status: form.status,
    });
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Contribution recorded.');
    setModalOpen(false);
    load();
  };

  const markCompleted = async (id: string) => {
    const { error } = await supabase
      .from('contributions')
      .update({ status: 'completed' })
      .eq('id', id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Contribution marked completed.');
    load();
  };

  const filtered = contributions.filter((c) => {
    const sOk = statusFilter === 'all' || c.status === statusFilter;
    const cOk = circleFilter === 'all' || c.circle_id === circleFilter;
    return sOk && cOk;
  });

  const totalContributed = contributions
    .filter((c) => c.status === 'completed')
    .reduce((sum, c) => sum + Number(c.amount || 0), 0);
  const pendingCount = contributions.filter((c) => c.status === 'pending').length;
  const missedCount = contributions.filter((c) => c.status === 'missed').length;

  const availableMembers = members.filter((m) => m.circle_id === form.circle_id);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Contributions</h1>
          <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
            Record and verify member contributions across active circles.
          </p>
        </div>
        <Button
          onClick={() => {
            const first = circles[0];
            setForm({
              circle_id: first?.id || '',
              member_id: '',
              amount: first ? String(first.contribution_amount) : '',
              contribution_date: toISODate(),
              status: 'completed',
            });
            setModalOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          Record Contribution
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[hsl(var(--muted-foreground))]">Total Contributed</p>
            <p className="mt-1 text-xl font-bold tabular-nums">{formatNaira(totalContributed)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[hsl(var(--muted-foreground))]">Pending</p>
            <p className="mt-1 text-xl font-bold tabular-nums">{pendingCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[hsl(var(--muted-foreground))]">Missed</p>
            <p className="mt-1 text-xl font-bold tabular-nums">{missedCount}</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <SelectField
          value={circleFilter}
          onChange={(e) => setCircleFilter(e.target.value)}
          className="sm:w-56"
        >
          <option value="all">All Circles</option>
          {circles.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="sm:w-44"
        >
          <option value="all">All Statuses</option>
          <option value="completed">Completed</option>
          <option value="pending">Pending</option>
          <option value="missed">Missed</option>
        </SelectField>
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-5">
              <SkeletonRows rows={5} />
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={Wallet}
                title="No contributions recorded"
                description="Record member contributions to build circle pools."
                action={<Button onClick={() => setModalOpen(true)}>Record Contribution</Button>}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[hsl(var(--border))] text-left text-xs text-[hsl(var(--muted-foreground))]">
                    <th className="px-4 py-3 font-medium">Member</th>
                    <th className="px-4 py-3 font-medium">Circle</th>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 text-right font-medium">Amount</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[hsl(var(--border))]">
                  {filtered.map((c) => (
                    <tr key={c.id} className="hover:bg-[hsl(var(--muted)/0.45)]">
                      <td className="px-4 py-3 font-medium">{c.member?.full_name || '—'}</td>
                      <td className="px-4 py-3 text-[hsl(var(--muted-foreground))]">
                        {c.circle?.name || '—'}
                      </td>
                      <td className="px-4 py-3 text-[hsl(var(--muted-foreground))] tabular-nums">
                        {formatDate(c.contribution_date)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        {formatNaira(c.amount)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusText status={c.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {c.status === 'pending' && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => markCompleted(c.id)}
                          >
                            <Check className="h-3.5 w-3.5" />
                            Confirm
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Contribution"
        description="Log a circle contribution payment for an enrolled member."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <FieldLabel>Circle</FieldLabel>
            <SelectField
              required
              value={form.circle_id}
              onChange={(e) => handleCircleChange(e.target.value)}
            >
              <option value="">Select circle</option>
              {circles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </SelectField>
          </div>
          <div className="space-y-1.5">
            <FieldLabel>Member</FieldLabel>
            <SelectField
              required
              value={form.member_id}
              onChange={(e) => setForm({ ...form, member_id: e.target.value })}
            >
              <option value="">
                {availableMembers.length === 0 ? 'No members in this circle' : 'Select member'}
              </option>
              {availableMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name}
                </option>
              ))}
            </SelectField>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel>Amount (NGN)</FieldLabel>
              <Input
                type="number"
                required
                min={1}
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Contribution Date</FieldLabel>
              <Input
                type="date"
                required
                value={form.contribution_date}
                onChange={(e) => setForm({ ...form, contribution_date: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <FieldLabel>Status</FieldLabel>
            <SelectField
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            >
              <option value="completed">Completed</option>
              <option value="pending">Pending</option>
              <option value="missed">Missed</option>
            </SelectField>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || availableMembers.length === 0}>
              {saving ? 'Saving...' : 'Save Contribution'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
