import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { ROLE_LABELS } from '../config/nav.jsx';
import { getUserMe, updateUserMe } from '../features/users/api';
import { uploadProfilePhoto, profilePhotoUrl } from '../features/auth/api';
import Card, { CardBody, CardHeader } from '../components/ui/Card';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import { Input } from '../components/ui/Form';
import { ErrorState } from '../components/ui/EmptyState';
import { CenterSpinner } from '../components/ui/Spinner';
import { getErrorMessage } from '../services/api';
import { toastSuccess, toastError } from '../components/ui/Toast';

/**
 * Profile (Master Fixation). Loads /users/me (audience-safe shape) and allows
 * editing the display fields (firstName / lastName / phone). Roles and
 * assignment context are read-only. Authorization fields are never edited here.
 */

const PHOTO_MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function readImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read this image. Only JPEG, PNG or WebP photos are supported.'));
    };
    img.src = url;
  });
}

async function preparePhotoFile(file) {
  if (file.size <= PHOTO_MAX_BYTES && ALLOWED_PHOTO_TYPES.includes(file.type)) {
    return file;
  }
  const img = await readImage(file);
  const MAX_EDGE = 1280;
  const scale = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').drawImage(img, 0, 0, width, height);
  const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo';
  const attempts = [
    { type: file.type === 'image/png' ? 'image/png' : 'image/jpeg', quality: 0.9 },
    { type: 'image/jpeg', quality: 0.85 },
    { type: 'image/jpeg', quality: 0.6 },
  ];
  for (const attempt of attempts) {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, attempt.type, attempt.quality));
    if (blob && blob.size <= PHOTO_MAX_BYTES) {
      return new File([blob], `${baseName}.${attempt.type === 'image/png' ? 'png' : 'jpg'}`, { type: blob.type });
    }
  }
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.5));
  if (!blob) throw new Error('Could not prepare the photo. Please try a smaller image.');
  return new File([blob], `${baseName}.jpg`, { type: blob.type });
}

export default function ProfilePage() {
  const navigate = useNavigate();
  const authUser = useAuthStore((s) => s.user);
  const setSessionUser = useAuthStore((s) => s.setSessionUser);
  const setUserPhoto = useAuthStore((s) => s.setUserPhoto);

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ firstName: '', lastName: '', phone: '' });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getUserMe();
      setProfile(data);
      setForm({ firstName: data.firstName || '', lastName: data.lastName || '', phone: data.phone || '' });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const save = async () => {
    if (!form.firstName.trim() || !form.lastName.trim()) {
      setFormError('First name and last name are required.');
      return;
    }
    setBusy(true);
    setFormError('');
    try {
      const updated = await updateUserMe({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        phone: form.phone.trim() || undefined,
      });
      setProfile(updated);
      setSessionUser(updated);
      toastSuccess('Profile updated');
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <PageHeader title="Profile" subtitle="Your account details, roles and assignment context." />
  );

  if (loading) {
    return (
      <div>
        {header}
        <CenterSpinner message="Loading profile…" />
      </div>
    );
  }

  if (error) {
    return (
      <div>
        {header}
        <ErrorState message={error} onRetry={loadProfile} />
      </div>
    );
  }

  const initials = `${(profile?.firstName || authUser?.firstName)?.[0] || ''}${(profile?.lastName || authUser?.lastName)?.[0] || ''}`.toUpperCase();
  const roles = profile?.roles || authUser?.roles || [];
  const photoUrl = profile?.photoUrl || authUser?.photoUrl || '';
  const photoSrc = profilePhotoUrl(photoUrl);

  const handlePhotoChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const data = await uploadProfilePhoto(await preparePhotoFile(file));
      setProfile((p) => (p ? { ...p, photoUrl: data.photoUrl } : p));
      setUserPhoto(data.photoUrl);
      toastSuccess('Profile photo updated');
    } catch (err) {
      toastError(getErrorMessage(err) || 'Photo upload failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      {header}

      <div className="grid max-w-4xl gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="Profile photo" subtitle="JPEG, PNG or WebP up to 2 MB." />
          <CardBody className="flex flex-col items-center text-center">
            {photoSrc ? (
              <img
                src={photoSrc}
                alt="Your profile"
                className="h-20 w-20 rounded-full object-cover ring-2 ring-brand-100"
              />
            ) : (
              <span className="flex h-20 w-20 items-center justify-center rounded-full bg-brand-700 text-2xl font-bold text-white">
                {initials || '?'}
              </span>
            )}

            <input
              ref={fileRef}
              id="profile-photo"
              name="photo"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={handlePhotoChange}
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="mt-3"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              aria-controls="profile-photo"
            >
              {uploading ? 'Uploading…' : photoSrc ? 'Change photo' : 'Add a photo'}
            </Button>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Larger images are resized automatically before upload.
            </p>

            <p className="mt-4 text-sm font-semibold text-slate-900">
              {profile?.firstName} {profile?.lastName}
            </p>
            <p className="text-xs text-slate-500">{profile?.email}</p>

            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {roles.map((role) => (
                <Badge key={role} tone="brand">
                  {ROLE_LABELS[role] || role}
                </Badge>
              ))}
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mt-4 w-full"
              onClick={() => navigate('/change-password')}
            >
              Change password
            </Button>
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Edit profile" subtitle="Only your display fields are editable." />
          <CardBody>
            {formError && (
              <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                {formError}
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="First name" required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
              <Input label="Last name" required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
              <Input label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+1234567890" />
            </div>
            <div className="mt-4 flex justify-end border-t border-slate-100 pt-4">
              <Button variant="brand" onClick={save} loading={busy}>Save changes</Button>
            </div>
          </CardBody>
        </Card>

        {profile?.profile && Object.keys(profile.profile).length > 0 && (
          <Card className="lg:col-span-3">
            <CardHeader title="Assignment details" subtitle="Role-specific context managed by your administrator." />
            <CardBody>
              <AssignmentContext profile={profile.profile} />
            </CardBody>
          </Card>
        )}
      </div>
    </div>
  );
}

function AssignmentContext({ profile }) {
  const rows = [];

  if (profile.student) {
    rows.push(
      ['Student ID', profile.student.studentId],
      ['Program', profile.student.programName],
      ['Academic level', profile.student.academicLevel],
      ['Department', profile.student.department?.name]
    );
  }
  if (profile.company) {
    rows.push(
      ['Organization', profile.company.organization?.name],
      ['Job title', profile.company.jobTitle],
      ['Primary contact', profile.company.isPrimary ? 'Yes' : 'No']
    );
  }
  if (profile.academic) {
    rows.push(
      ['Specialization', profile.academic.specialization],
      ['Department', profile.academic.department?.name]
    );
  }
  if (profile.hod) {
    rows.push(['Department', profile.hod.department?.name]);
  }

  return (
    <dl className="grid gap-3 text-sm sm:grid-cols-3">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs font-medium text-slate-500">{label}</dt>
          <dd className="text-sm text-slate-800">{value || '—'}</dd>
        </div>
      ))}
    </dl>
  );
}
