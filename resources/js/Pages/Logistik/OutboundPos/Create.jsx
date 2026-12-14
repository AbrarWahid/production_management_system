import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, useForm } from '@inertiajs/react';
import OutboundPoEditor from '@/components/logistik/OutboundPoEditor';
import { useState } from 'react';

export default function Create({ jobSheet, vendors, selectedVendor }) {
    const { data, setData, post, processing, errors } = useForm({
        vendor_id: selectedVendor ? selectedVendor.id : '',
        po_number: '',
        amount: ''
    });
    
    const [isAlertOpen, setIsAlertOpen] = useState(false);

    const handleFormSubmit = (e) => {
        e.preventDefault();
        // Buka modal konfirmasi terlebih dahulu
        setIsAlertOpen(true);
    };

    const confirmSubmit = () => {
        post(route('logistik.outbound-pos.store', jobSheet.id));
        setIsAlertOpen(false);
    };

    const inquiry = jobSheet.purchase_order?.quotation?.inquiry;

    return (
        <AuthenticatedLayout>
            <Head title="Terbitkan PO Vendor" />
            <OutboundPoEditor
                mode="create"
                jobSheet={jobSheet}
                inquiry={inquiry}
                selectedVendor={selectedVendor}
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
