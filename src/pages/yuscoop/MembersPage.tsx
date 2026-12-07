import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, Users } from 'lucide-react';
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
  useToast,
} from '../../components/ui/Primitives';
import { supabase } from '../../lib/supabase';
import type { Circle, CircleMember } from '../../types/database';

export function MembersPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [members, setMembers] = useState<CircleMember[]>([]);
  const [circles, setCircles] = useState<Circle[]>([]);
  const [search, setSearch] = useState('');
  const [circleFilter, setCircleFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CircleMember | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    circle_id: '',
    full_name: '',
    phone: '',
    email: '',
    gender: 'Male',
    address: '',
    next_of_kin_name: '',
    next_of_kin_phone: '',
    next_of_kin_relationship: '',
    position: '1',
  });

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: mData }, { data: cData }] = await Promise.all([
      supabase
        .from('circle_members')
        .select('*, circle:circles(*)')
        .order('created_at', { ascending: false }),
      supabase.from('circles').select('*').order('name'),
    ]);
    setMembers((mData as CircleMember[]) || []);
    setCircles((cData as Circle[]) || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      circle_id: circles[0]?.id || '',
      full_name: '',
      phone: '',
      email: '',
      gender: 'Male',
      address: '',
      next_of_kin_name: '',
      next_of_kin_phone: '',
      next_of_kin_relationship: '',
      position: '1',
    });
    setModalOpen(true);
  };

  const openEdit = (m: CircleMember) => {
    setEditing(m);
    setForm({
      circle_id: m.circle_id || '',
      full_name: m.full_name || '',
      phone: m.phone || '',
      email: m.email || '',
      gender: m.gender || 'Male',
      address: m.address || '',
      next_of_kin_name: m.next_of_kin_name || '',
      next_of_kin_phone: m.next_of_kin_phone || '',
      next_of_kin_relationship: m.next_of_kin_relationship || '',
      position: String(m.position || 1),
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      circle_id: form.circle_id,
      full_name: form.full_name.trim(),
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
      gender: form.gender,
      address: form.address.trim() || null,
      next_of_kin_name: form.next_of_kin_name.trim() || null,
      next_of_kin_phone: form.next_of_kin_phone.trim() || null,
      next_of_kin_relationship: form.next_of_kin_relationship.trim() || null,
      position: Number(form.position) || 1,
    };

    const { error } = editing
      ? await supabase.from('circle_members').update(payload).eq('id', editing.id)
      : await supabase.from('circle_members').insert(payload);

    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(editing ? 'Member updated.' : 'Member enrolled.');
    setModalOpen(false);
    load();
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from('circle_members').delete().eq('id', id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Member removed.');
    load();
  };

  const filtered = members.filter((m) => {
    const matchesSearch =
      m.full_name.toLowerCase().includes(search.toLowerCase()) ||
      (m.phone || '').toLowerCase().includes(search.toLowerCase()) ||
      (m.email || '').toLowerCase().includes(search.toLowerCase());
    const matchesCircle = circleFilter === 'all' || m.circle_id === circleFilter;
    return matchesSearch && matchesCircle;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Members</h1>
          <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
            Enrolled co-operative circle members, contact records, and next of kin.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Add Member
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Input
          placeholder="Search name, phone or email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="sm:max-w-xs"
        />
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
                icon={Users}
                title="No circle members yet"
                description="Enroll members into a co-operative circle to track contributions and payout positions."
                action={<Button onClick={openCreate}>Enroll First Member</Button>}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[hsl(var(--border))] text-left text-xs text-[hsl(var(--muted-foreground))]">
                    <th className="px-4 py-3 font-medium">Name</th>
                    <th className="px-4 py-3 font-medium">Circle</th>
                    <th className="px-4 py-3 font-medium">Phone &amp; Email</th>
                    <th className="px-4 py-3 font-medium">Next of Kin</th>
                    <th className="px-4 py-3 text-right font-medium">Position</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[hsl(var(--border))]">
                  {filtered.map((m) => (
                    <tr key={m.id} className="hover:bg-[hsl(var(--muted)/0.45)]">
                      <td className="px-4 py-3">
                        <p className="font-medium">{m.full_name}</p>
                        <p className="text-xs text-[hsl(var(--muted-foreground))]">
                          {m.gender || '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-[hsl(var(--muted-foreground))]">
                        {m.circle?.name || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <p className="tabular-nums">{m.phone || '—'}</p>
                        <p className="text-xs text-[hsl(var(--muted-foreground))]">
                          {m.email || '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p>{m.next_of_kin_name || '—'}</p>
                        <p className="text-xs text-[hsl(var(--muted-foreground))]">
                          {m.next_of_kin_relationship || ''} {m.next_of_kin_phone || ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num">
                        #{m.position || 1}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEdit(m)}
                            aria-label={`Edit ${m.full_name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDelete(m.id)}
                            aria-label={`Delete ${m.full_name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-[hsl(var(--destructive))]" />
                          </Button>
                        </div>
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
        title={editing ? 'Edit Member' : 'Enroll Circle Member'}
        description="Personal information and next-of-kin verification details."
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <p className="text-xs font-semibold text-[hsl(var(--foreground))]">
            Personal Information
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <FieldLabel>Circle</FieldLabel>
              <SelectField
                required
                value={form.circle_id}
                onChange={(e) => setForm({ ...form, circle_id: e.target.value })}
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
              <FieldLabel>Full Name</FieldLabel>
              <Input
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Phone</FieldLabel>
              <Input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Email</FieldLabel>
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Gender</FieldLabel>
              <SelectField
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </SelectField>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <FieldLabel>Address</FieldLabel>
              <Input
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>
          </div>

          <p className="border-t border-[hsl(var(--border))] pt-3 text-xs font-semibold">
            Next of Kin &amp; Cycle Position
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel>Next of Kin Name</FieldLabel>
              <Input
                value={form.next_of_kin_name}
                onChange={(e) => setForm({ ...form, next_of_kin_name: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Next of Kin Phone</FieldLabel>
              <Input
                value={form.next_of_kin_phone}
                onChange={(e) => setForm({ ...form, next_of_kin_phone: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Relationship</FieldLabel>
              <Input
                value={form.next_of_kin_relationship}
                onChange={(e) => setForm({ ...form, next_of_kin_relationship: e.target.value })}
                placeholder="e.g. Spouse, Sibling"
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Payout Position</FieldLabel>
              <Input
                type="number"
                min={1}
                value={form.position}
                onChange={(e) => setForm({ ...form, position: e.target.value })}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Member'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
