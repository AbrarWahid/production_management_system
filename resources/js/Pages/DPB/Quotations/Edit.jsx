import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, useForm } from '@inertiajs/react';
import QuotationEditor from '@/components/dpb/QuotationEditor';
import { useState, useEffect } from 'react';

export default function Edit({ quotation }) {
    const inquiry = quotation.inquiry;
    
    // Fallback if products is somehow null/empty in DB
    const initialProducts = Array.isArray(quotation.products) && quotation.products.length > 0
        ? quotation.products
        : [{ name: '', quantity: 1, material: '', unit_price: 0, total_price: 0 }];

    const { data, setData, patch, processing, errors } = useForm({
        quotation_number: quotation.quotation_number || '',
        products: initialProducts,
        notes: quotation.notes || '',
        payment_terms: quotation.payment_terms || ''
    });

    const [isConfirming, setIsConfirming] = useState(false);

    // Auto-calculate total prices
    useEffect(() => {
        const updatedProducts = data.products.map(p => ({
            ...p,
            total_price: (Number(p.quantity) || 0) * (Number(p.unit_price) || 0)
        }));
        
        const hasChanges = updatedProducts.some((p, i) => p.total_price !== data.products[i].total_price);
        
        if (hasChanges) {
            setData('products', updatedProducts);
        }
    }, [data.products]);

    const totalQuotationAmount = data.products.reduce((acc, p) => acc + (p.total_price || 0), 0);

    const submit = (e) => {
        if (e) e.preventDefault();
        patch(route('dpb.quotations.update', quotation.id), {
            onFinish: () => setIsConfirming(false)
        });
    };

    const addProduct = () => {
        setData('products', [...data.products, { name: '', quantity: 1, material: '', unit_price: 0, total_price: 0 }]);
    };

    const removeProduct = (index) => {
        if (data.products.length > 1) {
            const newProducts = [...data.products];
            newProducts.splice(index, 1);
            setData('products', newProducts);
        }
    };

    const updateProduct = (index, field, value) => {
        const newProducts = [...data.products];
        newProducts[index][field] = value;
        setData('products', newProducts);
    };

    return (
        <AuthenticatedLayout>
            <Head title={`Edit Kalkulasi Harga - ${quotation.quotation_number}`} />
            <QuotationEditor
                mode="edit"
                inquiry={inquiry}
                quotation={quotation} data={data}
                setData={setData}
                errors={errors}
                processing={processing}
                total={totalQuotationAmount}
                addProduct={addProduct}
                removeProduct={removeProduct}
                updateProduct={updateProduct}
                submit={submit}
                isConfirming={isConfirming}
                setIsConfirming={setIsConfirming}
            />
        </AuthenticatedLayout>
    );
}
