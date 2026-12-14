import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, useForm } from '@inertiajs/react';
import DeliveryOrderEditor from '@/components/logistik/DeliveryOrderEditor';
import { useState } from 'react';

export default function Edit({ deliveryOrder }) {
    const jobSheet = deliveryOrder.job_sheet;
    const customerName = jobSheet?.purchase_order?.quotation?.inquiry?.customer?.name || '-';
    const poNumber = jobSheet?.purchase_order?.po_number || '-';
    const requestType = jobSheet?.purchase_order?.quotation?.inquiry?.request_type || '-';

    const { data, setData, patch, processing, errors } = useForm({
        do_number: deliveryOrder.do_number,
        delivery_date: deliveryOrder.delivery_date,
        quantity: deliveryOrder.quantity,
        description: deliveryOrder.description,
        forwarding_instructions: deliveryOrder.forwarding_instructions || ''
    });

    const [isConfirming, setIsConfirming] = useState(false);

    const submit = (e) => {
        if (e) e.preventDefault();
        patch(route('logistik.delivery-orders.update', deliveryOrder.id), {
            onFinish: () => setIsConfirming(false)
        });
    };

    return (
        <AuthenticatedLayout>
            <Head title="Edit Delivery Order" />
            <DeliveryOrderEditor
                mode="edit"
                jobSheet={jobSheet}
                customerName={customerName}
                poNumber={poNumber}
                requestType={requestType}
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
