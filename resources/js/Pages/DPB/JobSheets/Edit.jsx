import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, useForm } from '@inertiajs/react';
import JobSheetEditor from '@/components/dpb/JobSheetEditor';
import { useState } from 'react';

export default function Edit({ jobSheet }) {
    const purchaseOrder = jobSheet.purchase_order;

    const { data, setData, patch, processing, errors } = useForm({
        job_sheet_number: jobSheet.job_sheet_number || '',
        pic: jobSheet.pic || '',
        delivery_date: jobSheet.delivery_date || '',
        details: jobSheet.details || ''
    });

    const [isConfirming, setIsConfirming] = useState(false);

    const submit = (e) => {
        if (e) e.preventDefault();
        patch(route('dpb.job-sheets.update', jobSheet.id), {
            onFinish: () => setIsConfirming(false)
        });
    };

    const inquiry = purchaseOrder.quotation?.inquiry;
    const isOuthouse = inquiry?.feasibility_status === 'feasible_outhouse';

    return (
        <AuthenticatedLayout>
            <Head title={`Edit Job Sheet ${jobSheet.job_sheet_number}`} />
            <JobSheetEditor
                mode="edit"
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
