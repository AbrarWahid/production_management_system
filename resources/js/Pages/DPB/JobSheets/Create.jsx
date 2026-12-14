import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, useForm } from '@inertiajs/react';
import JobSheetEditor from '@/components/dpb/JobSheetEditor';
import { useState } from 'react';

export default function Create({ purchaseOrder, generatedJobSheetNumber }) {
    const inquiry = purchaseOrder.quotation?.inquiry;

    const { data, setData, post, processing, errors } = useForm({
        job_sheet_number: generatedJobSheetNumber || '',
        pic: '',
        delivery_date: inquiry?.target_delivery || inquiry?.details?.target_delivery || inquiry?.details?.tanggal_pelaksanaan || '',
        details: ''
    });

    const [isConfirming, setIsConfirming] = useState(false);

    const submit = (e) => {
        if (e) e.preventDefault();
        post(route('dpb.job-sheets.store', purchaseOrder.id), {
            onFinish: () => setIsConfirming(false)
        });
    };

    const isOuthouse = inquiry?.feasibility_status === 'feasible_outhouse';

    return (
        <AuthenticatedLayout>
            <Head title="Buat Job Sheet" />
            <JobSheetEditor
                mode="create"
                purchaseOrder={purchaseOrder}
                inquiry={inquiry}
                isOuthouse={isOuthouse}
                data={data}
                setData={setData}
                errors={errors}
                processing={processing}
                submit={submit}
                isConfirming={isConfirming}
                setIsConfirming={setIsConfirming}
            />
        </AuthenticatedLayout>
    );
}
