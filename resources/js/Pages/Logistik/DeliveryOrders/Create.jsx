import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, useForm } from '@inertiajs/react';
import DeliveryOrderEditor from '@/components/logistik/DeliveryOrderEditor';
import { useState } from 'react';

export default function Create({ jobSheet, generatedDoNumber }) {
    const customerName = jobSheet.purchase_order?.quotation?.inquiry?.customer?.name || '-';
    const poNumber = jobSheet.purchase_order?.po_number || '-';
    const inquiry = jobSheet.purchase_order?.quotation?.inquiry;
    
    const rawQuantity = inquiry?.quantity || inquiry?.details?.jumlah || '';
    const defaultQuantity = String(rawQuantity);
    
    const rawDescription = inquiry?.details?.nama_barang || inquiry?.description || '';
    const defaultDescription = String(rawDescription);
    
    // Default format date YYYY-MM-DD synchronized from Inquiry target_delivery / JobSheet delivery_date
    const today = new Date().toISOString().split('T')[0];
    const defaultDeliveryDate = inquiry?.target_delivery
        || inquiry?.details?.target_delivery
        || inquiry?.details?.tanggal_pelaksanaan
        || jobSheet.delivery_date
        || today;

    const { data, setData, post, processing, errors } = useForm({
        do_number: generatedDoNumber || '',
        delivery_date: defaultDeliveryDate,
        quantity: defaultQuantity,
        description: defaultDescription,
        forwarding_instructions: ''
    });

    const [isConfirming, setIsConfirming] = useState(false);

    const submit = (e) => {
        if (e) e.preventDefault();
        post(route('logistik.delivery-orders.store', jobSheet.id), {
            onFinish: () => setIsConfirming(false)
        });
    };

    return (
        <AuthenticatedLayout>
            <Head title="Buat Delivery Order" />
            <DeliveryOrderEditor
                mode="create"
                jobSheet={jobSheet}
                customerName={customerName}
                poNumber={poNumber}
                requestType={jobSheet.purchase_order?.quotation?.inquiry?.request_type}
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
