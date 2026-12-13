import { useForm } from '@inertiajs/react';
import { Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/primitives/button';
import { Input } from '@/components/primitives/input';
import { ConfirmDialog, FormField, FormSection } from '@/components/system';

export default function DeleteUserForm({ className = '' }) {
    const [confirmingUserDeletion, setConfirmingUserDeletion] = useState(false);
    const passwordInput = useRef();

    const {
        data,
        setData,
        delete: destroy,
        processing,
        reset,
        errors,
        clearErrors,
    } = useForm({
        password: '',
    });

    const confirmUserDeletion = () => {
        setConfirmingUserDeletion(true);
    };

    const deleteUser = (e) => {
        e.preventDefault();

        destroy(route('profile.destroy'), {
            preserveScroll: true,
            onSuccess: () => closeModal(),
            onError: () => passwordInput.current.focus(),
            onFinish: () => reset(),
        });
    };

    const closeModal = () => {
        setConfirmingUserDeletion(false);

        clearErrors();
        reset();
    };

    return (
        <FormSection
            index="03"
            title="Hapus Akun"
            description="Setelah akun dihapus, seluruh data dan aksesnya akan terhapus permanen."
            className={className}
        >
            <div className="flex flex-col gap-4 rounded-lg border border-status-danger-line bg-status-danger-bg p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-body-sm text-status-danger-fg">Akun yang memiliki riwayat pengajuan atau transaksi tidak dapat dihapus agar dokumen tetap tersimpan. Unduh atau simpan data yang masih Anda perlukan sebelum menghapus akun.</p>
                <Button type="button" variant="destructive" size="lg" onClick={confirmUserDeletion} className="shrink-0">
                    <Trash2 aria-hidden="true" /> Hapus Akun
                </Button>
            </div>

            <ConfirmDialog
                open={confirmingUserDeletion}
                onOpenChange={(open) => { if (!open && !processing) closeModal(); }}
                tone="danger"
                title="Yakin ingin menghapus akun Anda?"
                description="Setelah akun dihapus, seluruh data akan terhapus permanen. Masukkan password Anda untuk mengonfirmasi penghapusan akun."
                confirmLabel="Hapus Akun"
                loading={processing}
                onConfirm={deleteUser}
            >
                {errors.account && (
                    <p id="delete_account-error" role="alert" className="rounded-md border border-status-danger-line bg-status-danger-bg p-3 text-body-sm text-status-danger-fg">{errors.account}</p>
                )}
                <form onSubmit={deleteUser} noValidate>
                    <FormField id="delete_password" label="Password" error={errors.password}>
                        <Input ref={passwordInput} type="password" value={data.password} onChange={(e) => setData('password', e.target.value)} placeholder="Password" autoComplete="current-password" />
                    </FormField>
                </form>
            </ConfirmDialog>
        </FormSection>
    );
}
