import React, { useState, useRef, useEffect, useCallback } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { FileUp, File, X, CheckCircle2, Download, AlertCircle, RefreshCw, ChevronRight, TriangleAlert, Search, Calendar } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

import { useExtractShipperData, useGenerateShipperLabel } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Progress } from "@/components/ui/progress";

type MissingField = {
  field: string;
  label: string;
};

type ShipperData = {
  product_name: string;
  gtin: string;
  quantity: string;
  inner_pack: string;
  material_number: string;
  label_specification: string;
  storage_requirements?: string | null;
  batch_number?: string | null;
  expiration_date?: string | null;
  active_ingredient?: string | null;
  distributed_by: string;
};

type GenerateResponse = {
  success: boolean;
  message: string;
  document_id: string;
  file_name: string;
  blob_path: string;
  download_url: string;
};

const reviewSchema = z.object({
  product_name: z.string().min(1, "Product name is required"),
  gtin: z.string().min(1, "GTIN is required"),
  quantity: z.string().min(1, "Quantity is required"),
  inner_pack: z.string().min(1, "Inner pack is required"),
  material_number: z.string().min(1, "Material number is required"),
  label_specification: z.string().min(1, "Label specification is required"),
  storage_requirements: z.string().min(1, "Storage requirements are required"),
  batch_number: z.string().min(1, "Batch number is required"),
  expiration_date: z.string().min(1, "Expiration date is required"),
  active_ingredient: z.string().min(1, "Active ingredient is required"),
  distributed_by: z.string().optional(),
});

type ReviewFormValues = z.infer<typeof reviewSchema>;

export default function App() {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const { toast } = useToast();

  const [materialNumber, setMaterialNumber] = useState("");
  const [formulaPdf, setFormulaPdf] = useState<File | null>(null);
  const [storagePdf, setStoragePdf] = useState<File | null>(null);
  const [extractedData, setExtractedData] = useState<ShipperData | null>(null);
  const [missingFields, setMissingFields] = useState<MissingField[]>([]);
  const [generateResult, setGenerateResult] = useState<GenerateResponse | null>(null);

  const extractMutation = useExtractShipperData();
  const generateMutation = useGenerateShipperLabel();

  const [loadingText, setLoadingText] = useState("");
  const [progressValue, setProgressValue] = useState(0);

  // File Drop Handlers
  const handleFileDrop = (e: React.DragEvent<HTMLDivElement>, setter: (f: File | null) => void) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      if (file.type !== "application/pdf") {
        toast({ title: "Invalid File", description: "Only PDF files are allowed", variant: "destructive" });
        return;
      }
      if (file.size > 50 * 1024 * 1024) {
        toast({ title: "File Too Large", description: "Max file size is 50MB", variant: "destructive" });
        return;
      }
      setter(file);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, setter: (f: File | null) => void) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      if (file.type !== "application/pdf") {
        toast({ title: "Invalid File", description: "Only PDF files are allowed", variant: "destructive" });
        return;
      }
      if (file.size > 50 * 1024 * 1024) {
        toast({ title: "File Too Large", description: "Max file size is 50MB", variant: "destructive" });
        return;
      }
      setter(file);
    }
  };

  const canExtract = materialNumber.trim() !== "" && formulaPdf !== null && storagePdf !== null;

  const handleExtract = () => {
    if (!canExtract) return;
    extractMutation.mutate(
      {
        data: {
          material_number: materialNumber,
          formula_pdf: formulaPdf as Blob,
          storage_pdf: storagePdf as Blob,
        }
      },
      {
        onSuccess: (res) => {
          if (res.success && res.data) {
            setExtractedData(res.data);
            setMissingFields(res.missing_fields ?? []);
            setStep(2);
          } else {
            toast({ title: "Extraction Failed", description: "Could not extract data from the provided files.", variant: "destructive" });
          }
        },
        onError: (err: any) => {
          toast({
            title: "Extraction Error",
            description: err?.data?.detail || err?.message || "An unexpected error occurred during extraction.",
            variant: "destructive"
          });
        }
      }
    );
  };

  // Extraction loading animation
  useEffect(() => {
    if (!extractMutation.isPending) return;
    const messages = [
      "Validating documents...",
      "Fetching material details...",
      "Extracting Master Formula data...",
      "Extracting Storage & Shipping data...",
      "Preparing review form..."
    ];
    let i = 0;
    setLoadingText(messages[0]);
    setProgressValue(10);
    const intv = setInterval(() => {
      i++;
      if (i < messages.length) {
        setLoadingText(messages[i]);
        setProgressValue(10 + (i * 20));
      } else {
        setProgressValue(95);
      }
    }, 600);
    return () => clearInterval(intv);
  }, [extractMutation.isPending]);

  // Generation loading animation — driven by step === 3
  useEffect(() => {
    if (step !== 3) return;
    const messages = [
      "Generating PDF...",
      "Uploading to Azure Blob Storage...",
      "Preparing download..."
    ];
    let i = 0;
    setLoadingText(messages[0]);
    setProgressValue(30);
    const intv = setInterval(() => {
      i++;
      if (i < messages.length) {
        setLoadingText(messages[i]);
        setProgressValue(30 + (i * 30));
      } else {
        setProgressValue(95);
      }
    }, 800);
    return () => clearInterval(intv);
  }, [step]);

  // Generate Action — immediately move to step 3 so the screen transitions before the API call
  const handleGenerate = (values: ReviewFormValues) => {
    const { distributed_by, ...submitData } = values;

    // Move to Step 3 immediately so the user sees the loading screen
    setStep(3);
    setLoadingText("Generating PDF...");
    setProgressValue(30);

    generateMutation.mutate(
      { data: submitData },
      {
        onSuccess: (res) => {
          if (res.success) {
            setGenerateResult(res);
            setStep(4);
          } else {
            toast({ title: "Generation Failed", description: res.message || "Failed to generate label.", variant: "destructive" });
            setStep(2);
          }
        },
        onError: (err: any) => {
          toast({
            title: "Generation Error",
            description: err?.data?.detail || err?.message || "An unexpected error occurred.",
            variant: "destructive"
          });
          setStep(2);
        }
      }
    );
  };

  const handleReset = () => {
    setStep(1);
    setMaterialNumber("");
    setFormulaPdf(null);
    setStoragePdf(null);
    setExtractedData(null);
    setMissingFields([]);
    setGenerateResult(null);
  };

  return (
    <div className="min-h-screen w-full bg-background flex flex-col font-sans">
      <header className="bg-card border-b border-border px-6 py-4 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 bg-primary rounded shadow-sm flex items-center justify-center text-primary-foreground font-bold font-mono tracking-tight">K</div>
          <h1 className="text-xl font-bold tracking-tight text-card-foreground">Shipper Label Generator</h1>
        </div>
        <div className="text-sm font-medium text-muted-foreground flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
          System Operational
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto p-6 md:p-8">

        {/* Stepper */}
        <div className="mb-10 flex items-center justify-between max-w-3xl mx-auto relative before:absolute before:inset-0 before:top-1/2 before:-translate-y-1/2 before:h-0.5 before:bg-border before:z-0">
          {[
            { num: 1, label: "Upload Documents" },
            { num: 2, label: "Review Data" },
            { num: 3, label: "Generate Label" },
            { num: 4, label: "Complete" }
          ].map((s) => (
            <div key={s.num} className="relative z-10 flex flex-col items-center gap-2 bg-background px-2">
              <div className={`h-8 w-8 rounded-full flex items-center justify-center text-sm font-bold border-2 transition-colors duration-200 ${
                step > s.num ? "bg-primary border-primary text-primary-foreground" :
                step === s.num ? "bg-card border-primary text-primary" :
                "bg-card border-border text-muted-foreground"
              }`}>
                {step > s.num ? <CheckCircle2 className="w-4 h-4" /> : s.num}
              </div>
              <span className={`text-xs font-semibold uppercase tracking-wider ${
                step >= s.num ? "text-foreground" : "text-muted-foreground"
              }`}>{s.label}</span>
            </div>
          ))}
        </div>

        {/* Step 1: Upload Documents */}
        {step === 1 && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
            <Card className="shadow-md border-border/60">
              <CardHeader className="bg-muted/40 border-b border-border/40 pb-4">
                <CardTitle>Required Documents</CardTitle>
                <CardDescription>Provide the material number and associated PDFs to extract shipper label data.</CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-8">

                <div className="space-y-2 max-w-md">
                  <Label htmlFor="material-number" className="font-semibold text-foreground">Material Number</Label>
                  <Input
                    id="material-number"
                    data-testid="input-material-number"
                    placeholder="e.g. 0304491506"
                    value={materialNumber}
                    onChange={(e) => setMaterialNumber(e.target.value)}
                    className="font-mono bg-background"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Master Formula PDF */}
                  <div className="space-y-2">
                    <Label className="font-semibold text-foreground">Master Formula PDF</Label>
                    <div
                      className={`border-2 border-dashed rounded-lg p-6 flex flex-col items-center justify-center text-center transition-colors ${formulaPdf ? 'border-primary/50 bg-primary/5' : 'border-border hover:border-primary/30 hover:bg-muted/50'} cursor-pointer h-40 relative`}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => handleFileDrop(e, setFormulaPdf)}
                      onClick={() => document.getElementById('formula-upload')?.click()}
                      data-testid="dropzone-formula"
                    >
                      <input
                        id="formula-upload"
                        type="file"
                        accept="application/pdf"
                        className="hidden"
                        onChange={(e) => handleFileSelect(e, setFormulaPdf)}
                      />
                      {formulaPdf ? (
                        <div className="flex flex-col items-center gap-2">
                          <File className="w-8 h-8 text-primary" />
                          <div className="text-sm font-medium truncate max-w-[200px]">{formulaPdf.name}</div>
                          <div className="text-xs text-muted-foreground">{(formulaPdf.size / 1024 / 1024).toFixed(2)} MB</div>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="absolute top-2 right-2 h-6 w-6 text-muted-foreground hover:text-destructive"
                            onClick={(e) => { e.stopPropagation(); setFormulaPdf(null); }}
                            data-testid="button-remove-formula"
                          >
                            <X className="w-4 h-4" />
                          </Button>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center gap-2 text-muted-foreground">
                          <FileUp className="w-8 h-8 mb-1 opacity-70" />
                          <div className="text-sm font-medium">Drop PDF here or click to browse</div>
                          <div className="text-xs">Max 50MB</div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Storage PDF */}
                  <div className="space-y-2">
                    <Label className="font-semibold text-foreground">Storage & Shipping PDF</Label>
                    <div
                      className={`border-2 border-dashed rounded-lg p-6 flex flex-col items-center justify-center text-center transition-colors ${storagePdf ? 'border-primary/50 bg-primary/5' : 'border-border hover:border-primary/30 hover:bg-muted/50'} cursor-pointer h-40 relative`}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => handleFileDrop(e, setStoragePdf)}
                      onClick={() => document.getElementById('storage-upload')?.click()}
                      data-testid="dropzone-storage"
                    >
                      <input
                        id="storage-upload"
                        type="file"
                        accept="application/pdf"
                        className="hidden"
                        onChange={(e) => handleFileSelect(e, setStoragePdf)}
                      />
                      {storagePdf ? (
                        <div className="flex flex-col items-center gap-2">
                          <File className="w-8 h-8 text-primary" />
                          <div className="text-sm font-medium truncate max-w-[200px]">{storagePdf.name}</div>
                          <div className="text-xs text-muted-foreground">{(storagePdf.size / 1024 / 1024).toFixed(2)} MB</div>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="absolute top-2 right-2 h-6 w-6 text-muted-foreground hover:text-destructive"
                            onClick={(e) => { e.stopPropagation(); setStoragePdf(null); }}
                            data-testid="button-remove-storage"
                          >
                            <X className="w-4 h-4" />
                          </Button>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center gap-2 text-muted-foreground">
                          <FileUp className="w-8 h-8 mb-1 opacity-70" />
                          <div className="text-sm font-medium">Drop PDF here or click to browse</div>
                          <div className="text-xs">Max 50MB</div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {extractMutation.isPending && (
                  <div className="bg-muted/50 rounded-md p-4 space-y-3 mt-6">
                    <div className="flex justify-between text-sm font-medium">
                      <span className="text-primary">{loadingText}</span>
                      <span className="text-muted-foreground font-mono">{progressValue}%</span>
                    </div>
                    <Progress value={progressValue} className="h-2" />
                  </div>
                )}

              </CardContent>
              <CardFooter className="bg-muted/20 border-t border-border/40 p-6 flex justify-end">
                <Button
                  onClick={handleExtract}
                  disabled={!canExtract || extractMutation.isPending}
                  className="font-semibold shadow-sm"
                  data-testid="button-extract-data"
                >
                  {extractMutation.isPending ? (
                    <>
                      <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                      Extracting...
                    </>
                  ) : (
                    <>
                      Extract Data
                      <ChevronRight className="ml-2 h-4 w-4" />
                    </>
                  )}
                </Button>
              </CardFooter>
            </Card>
          </div>
        )}

        {/* Step 2: Review Data */}
        {step === 2 && extractedData && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
            <ReviewForm
              initialData={extractedData}
              missingFields={missingFields}
              onBack={() => setStep(1)}
              onSubmit={handleGenerate}
              isSubmitting={generateMutation.isPending}
            />
          </div>
        )}

        {/* Step 3: Generation Loading */}
        {step === 3 && (
           <div className="py-20 flex flex-col items-center justify-center animate-in fade-in duration-300 max-w-md mx-auto text-center space-y-8">
              <div className="relative">
                <div className="w-20 h-20 border-4 border-muted rounded-full"></div>
                <div className="w-20 h-20 border-4 border-primary rounded-full absolute top-0 left-0 border-t-transparent animate-spin"></div>
                <File className="w-8 h-8 text-primary absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
              </div>
              <div className="space-y-2 w-full">
                <h3 className="text-xl font-bold tracking-tight text-foreground">{loadingText}</h3>
                <Progress value={progressValue} className="h-2 w-full" />
              </div>
           </div>
        )}

        {/* Step 4: Complete */}
        {step === 4 && generateResult && (
          <div className="space-y-6 animate-in zoom-in-95 duration-500 max-w-2xl mx-auto">

            {/* Success card */}
            <Card className="border-border shadow-lg overflow-hidden">
              <div className="bg-emerald-500/10 border-b border-emerald-500/20 p-8 flex flex-col items-center text-center">
                <div className="w-16 h-16 bg-emerald-500 text-white rounded-full flex items-center justify-center mb-6 shadow-md">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h2 className="text-2xl font-bold text-foreground mb-2" data-testid="heading-success">Shipper Label Generated Successfully</h2>
                <p className="text-muted-foreground">The PDF has been generated and is uploading to Azure Blob Storage.</p>
              </div>

              <CardContent className="p-8 space-y-6">
                <div className="bg-muted/40 rounded-lg border border-border p-4 font-mono text-sm space-y-3">
                  <div className="flex flex-col gap-1">
                    <span className="text-muted-foreground text-xs uppercase tracking-wider font-sans font-semibold">File Name</span>
                    <span className="text-foreground break-all" data-testid="text-filename">{generateResult.file_name}</span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-muted-foreground text-xs uppercase tracking-wider font-sans font-semibold">Storage Path</span>
                    <span className="text-foreground break-all text-xs" data-testid="text-blobpath">{generateResult.blob_path}</span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-4 pt-2">
                  <Button
                    className="flex-1 font-semibold"
                    size="lg"
                    asChild
                    data-testid="button-download-pdf"
                  >
                    <a href={`/api/v1/shipper/download/${generateResult.document_id}`} target="_blank" rel="noopener noreferrer">
                      <Download className="w-5 h-5 mr-2" />
                      Download PDF
                    </a>
                  </Button>
                  <Button
                    variant="outline"
                    className="flex-1 font-semibold"
                    size="lg"
                    onClick={handleReset}
                    data-testid="button-generate-another"
                  >
                    Generate Another Label
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Date-range file finder */}
            <FileFinder />

          </div>
        )}

      </main>
    </div>
  );
}


// ---------------------------------------------------------------------------
// File Finder: search Azure Blob Storage files by date range
// ---------------------------------------------------------------------------
function FileFinder() {
  const today = new Date().toISOString().split("T")[0];
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [files, setFiles] = useState<string[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();

  const handleSearch = useCallback(async () => {
    if (!startDate || !endDate) return;
    setIsLoading(true);
    setError(null);
    setFiles(null);

    try {
      const params = new URLSearchParams({ start_date: startDate, end_date: endDate });
      const res = await fetch(`/api/v1/shipper/files?${params.toString()}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || `Server error (${res.status})`);
      }
      const data = await res.json();
      setFiles(data.files ?? []);
    } catch (err: any) {
      const msg = err?.message || "Failed to retrieve files. Check Azure connection.";
      setError(msg);
      toast({ title: "Search Failed", description: msg, variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  }, [startDate, endDate, toast]);

  return (
    <Card className="border-border shadow-md">
      <CardHeader className="bg-muted/40 border-b border-border/40 pb-4">
        <div className="flex items-center gap-2">
          <Calendar className="w-5 h-5 text-primary" />
          <CardTitle className="text-base">Find Files by Date Range</CardTitle>
        </div>
        <CardDescription>List all files in Azure Blob Storage updated between two dates.</CardDescription>
      </CardHeader>
      <CardContent className="p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label className="font-semibold text-sm">Start Date</Label>
            <Input
              type="date"
              value={startDate}
              max={endDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="font-mono"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="font-semibold text-sm">End Date</Label>
            <Input
              type="date"
              value={endDate}
              min={startDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="font-mono"
            />
          </div>
        </div>

        <Button
          onClick={handleSearch}
          disabled={isLoading || !startDate || !endDate}
          className="w-full font-semibold"
        >
          {isLoading ? (
            <>
              <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
              Searching...
            </>
          ) : (
            <>
              <Search className="mr-2 h-4 w-4" />
              Find Files
            </>
          )}
        </Button>

        {error && (
          <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {files !== null && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-foreground">
                {files.length === 0
                  ? "No files found in this date range"
                  : `${files.length} file${files.length !== 1 ? "s" : ""} found`}
              </span>
              <span className="text-xs text-muted-foreground font-mono">{startDate} → {endDate}</span>
            </div>

            {files.length > 0 && (
              <div className="max-h-64 overflow-y-auto rounded-md border border-border bg-muted/30 divide-y divide-border/60">
                {files.map((f, i) => (
                  <div key={i} className="px-3 py-2 font-mono text-xs text-foreground hover:bg-muted/60 transition-colors break-all">
                    {f}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}


// ---------------------------------------------------------------------------
// Review Form
// ---------------------------------------------------------------------------
function ReviewForm({
  initialData,
  missingFields,
  onBack,
  onSubmit,
  isSubmitting
}: {
  initialData: ShipperData;
  missingFields: MissingField[];
  onBack: () => void;
  onSubmit: (values: ReviewFormValues) => void;
  isSubmitting: boolean;
}) {
  const missingKeys = new Set(missingFields.map((m) => m.field));

  const form = useForm<ReviewFormValues>({
    resolver: zodResolver(reviewSchema),
    defaultValues: {
      product_name: initialData.product_name || "",
      gtin: initialData.gtin || "",
      quantity: initialData.quantity || "",
      inner_pack: initialData.inner_pack || "",
      material_number: initialData.material_number || "",
      label_specification: initialData.label_specification || "",
      storage_requirements: initialData.storage_requirements || "",
      batch_number: initialData.batch_number || "",
      expiration_date: initialData.expiration_date || "",
      active_ingredient: initialData.active_ingredient || "",
      distributed_by: initialData.distributed_by || "",
    }
  });

  const warnClass = "border-amber-400 ring-1 ring-amber-400 focus-visible:ring-amber-400";

  return (
    <Card className="shadow-md border-border/60">
      <CardHeader className="bg-muted/40 border-b border-border/40 pb-4">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Review Extracted Data</CardTitle>
            <CardDescription>Verify and edit the extracted data before generating the shipper label PDF.</CardDescription>
          </div>
        </div>

        {missingFields.length > 0 && (
          <div className="mt-3 flex items-start gap-2 rounded-md border border-amber-400/50 bg-amber-50 dark:bg-amber-950/20 px-4 py-3 text-sm text-amber-700 dark:text-amber-400">
            <TriangleAlert className="h-4 w-4 mt-0.5 shrink-0" />
            <div>
              <span className="font-semibold">Manual input required: </span>
              {missingFields.map((m, i) => (
                <span key={m.field}>{m.label}{i < missingFields.length - 1 ? ", " : ""}</span>
              ))}
              {" could not be extracted from the PDFs."}
            </div>
          </div>
        )}
      </CardHeader>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <CardContent className="p-6 space-y-6">

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <FormField control={form.control} name="product_name" render={({ field }) => (
                <FormItem>
                  <FormLabel className="font-semibold flex items-center gap-1">
                    Product Name and Description
                    {missingKeys.has("product_name") && <TriangleAlert className="w-3.5 h-3.5 text-amber-500" />}
                  </FormLabel>
                  <FormControl>
                    <Input {...field} className={missingKeys.has("product_name") ? warnClass : ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="gtin" render={({ field }) => (
                <FormItem>
                  <FormLabel className="font-semibold flex items-center gap-1">
                    Shipper GTIN Barcode
                    {missingKeys.has("gtin") && <TriangleAlert className="w-3.5 h-3.5 text-amber-500" />}
                  </FormLabel>
                  <FormControl>
                    <Input {...field} className={`font-mono ${missingKeys.has("gtin") ? warnClass : ""}`} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="quantity" render={({ field }) => (
                <FormItem>
                  <FormLabel className="font-semibold flex items-center gap-1">
                    Quantity per Case
                    {missingKeys.has("quantity") && <TriangleAlert className="w-3.5 h-3.5 text-amber-500" />}
                  </FormLabel>
                  <FormControl>
                    <Input {...field} className={missingKeys.has("quantity") ? warnClass : ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="inner_pack" render={({ field }) => (
                <FormItem>
                  <FormLabel className="font-semibold flex items-center gap-1">
                    Inner Pack
                    {missingKeys.has("inner_pack") && <TriangleAlert className="w-3.5 h-3.5 text-amber-500" />}
                  </FormLabel>
                  <FormControl>
                    <Input {...field} className={missingKeys.has("inner_pack") ? warnClass : ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="material_number" render={({ field }) => (
                <FormItem>
                  <FormLabel className="font-semibold flex items-center gap-1">
                    Material Number
                    {missingKeys.has("material_number") && <TriangleAlert className="w-3.5 h-3.5 text-amber-500" />}
                  </FormLabel>
                  <FormControl>
                    <Input {...field} className={`font-mono ${missingKeys.has("material_number") ? warnClass : ""}`} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="label_specification" render={({ field }) => (
                <FormItem>
                  <FormLabel className="font-semibold flex items-center gap-1">
                    Label Direct Print Specification Number
                    {missingKeys.has("label_specification") && <TriangleAlert className="w-3.5 h-3.5 text-amber-500" />}
                  </FormLabel>
                  <FormControl>
                    <Input {...field} className={`font-mono ${missingKeys.has("label_specification") ? warnClass : ""}`} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="storage_requirements" render={({ field }) => (
                <FormItem>
                  <FormLabel className="font-semibold flex items-center gap-1">
                    Storage Requirements
                    {missingKeys.has("storage_requirements") && <TriangleAlert className="w-3.5 h-3.5 text-amber-500" />}
                  </FormLabel>
                  <FormControl>
                    <Input {...field} className={missingKeys.has("storage_requirements") ? warnClass : ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="batch_number" render={({ field }) => (
                <FormItem>
                  <FormLabel className="font-semibold flex items-center gap-1">
                    Batch / Lot Number
                    {missingKeys.has("batch_number") && <TriangleAlert className="w-3.5 h-3.5 text-amber-500" />}
                  </FormLabel>
                  <FormControl>
                    <Input {...field} className={`font-mono ${missingKeys.has("batch_number") ? warnClass : ""}`} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="expiration_date" render={({ field }) => (
                <FormItem>
                  <FormLabel className="font-semibold flex items-center gap-1">
                    Expiration Date
                    {missingKeys.has("expiration_date") && <TriangleAlert className="w-3.5 h-3.5 text-amber-500" />}
                  </FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="e.g. 12/2026" className={missingKeys.has("expiration_date") ? warnClass : ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="active_ingredient" render={({ field }) => (
                <FormItem>
                  <FormLabel className="font-semibold flex items-center gap-1">
                    Active Ingredient
                    {missingKeys.has("active_ingredient") && <TriangleAlert className="w-3.5 h-3.5 text-amber-500" />}
                  </FormLabel>
                  <FormControl>
                    <Input {...field} className={missingKeys.has("active_ingredient") ? warnClass : ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            {/* Read-only Distributed By */}
            <div className="border border-border/50 rounded-lg p-4 bg-muted/20 space-y-2">
              <Label className="font-semibold text-sm text-muted-foreground uppercase tracking-wider">Distributed By (read-only)</Label>
              <p className="text-sm text-foreground whitespace-pre-line font-mono">
                {initialData.distributed_by}
              </p>
            </div>

          </CardContent>

          <CardFooter className="bg-muted/20 border-t border-border/40 p-6 flex justify-between gap-4">
            <Button type="button" variant="outline" onClick={onBack} disabled={isSubmitting}>
              ← Back
            </Button>
            <Button type="submit" disabled={isSubmitting} className="font-semibold shadow-sm">
              {isSubmitting ? (
                <>
                  <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  Generate Label
                  <ChevronRight className="ml-2 h-4 w-4" />
                </>
              )}
            </Button>
          </CardFooter>
        </form>
      </Form>
    </Card>
  );
}
