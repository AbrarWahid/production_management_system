import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, useForm } from '@inertiajs/react';
import QuotationEditor from '@/components/dpb/QuotationEditor';
import { useState, useEffect } from 'react';

export default function Create({ inquiry, generatedQuotationNumber }) {
    const initialProductName = inquiry.details?.nama_barang || inquiry.request_type;
    const initialQuantity = inquiry.request_type === 'Produksi Rekayasa' && inquiry.details?.jumlah 
        ? Number(inquiry.details.jumlah) 
        : '';

    const { data, setData, post, processing, errors } = useForm({
        quotation_number: generatedQuotationNumber || '',
        products: [
            { name: initialProductName, quantity: initialQuantity, material: '', unit_price: 0, total_price: 0 }
        ],
        notes: '',
        payment_terms: ''
    });

    const [isConfirming, setIsConfirming] = useState(false);

    // Auto-calculate total prices
    useEffect(() => {
        const updatedProducts = data.products.map(p => ({
            ...p,
            total_price: (Number(p.quantity) || 0) * (Number(p.unit_price) || 0)
        }));
        
        // Only update if there's an actual change in total_price to prevent infinite loop
        const hasChanges = updatedProducts.some((p, i) => p.total_price !== data.products[i].total_price);
        
        if (hasChanges) {
            setData('products', updatedProducts);
        }
    }, [data.products]);

    const totalQuotationAmount = data.products.reduce((acc, p) => acc + (p.total_price || 0), 0);

    const submit = (e) => {
        if (e) e.preventDefault();
        post(route('dpb.quotations.store', inquiry.id), {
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
            <Head title="Kalkulasi Harga" />
            <QuotationEditor
                mode="create"
                inquiry={inquiry}
                data={data}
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
