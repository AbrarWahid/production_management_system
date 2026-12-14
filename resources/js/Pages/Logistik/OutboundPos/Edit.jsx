import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, useForm } from '@inertiajs/react';
import OutboundPoEditor from '@/components/logistik/OutboundPoEditor';
import { useState } from 'react';

export default function Edit({ outboundPo, selectedVendor }) {
    const jobSheet = outboundPo.job_sheet;
    const { data, setData, patch, processing, errors } = useForm({
        vendor_id: outboundPo.vendor_id,
        po_number: outboundPo.po_number,
        amount: outboundPo.amount
    });
    
    const [isAlertOpen, setIsAlertOpen] = useState(false);

    const handleFormSubmit = (e) => {
        e.preventDefault();
        // Buka modal konfirmasi terlebih dahulu
        setIsAlertOpen(true);
    };

    const confirmSubmit = () => {
        patch(route('logistik.outbound-pos.update', outboundPo.id));
        setIsAlertOpen(false);
    };

    const inquiry = jobSheet?.purchase_order?.quotation?.inquiry;

    return (
        <AuthenticatedLayout>
            <Head title="Edit PO Vendor" />
            <OutboundPoEditor
                mode="edit"
                jobSheet={jobSheet}
                inquiry={inquiry}
                selectedVendor={selectedVendor}
                status={outboundPo.status}
                data={data}
                setData={setData}
                errors={errors}
                processing={processing}
                handleFormSubmit={handleFormSubmit}
                confirmSubmit={confirmSubmit}
                isAlertOpen={isAlertOpen}
                setIsAlertOpen={setIsAlertOpen}
            />
        </AuthenticatedLayout>
    );
}
