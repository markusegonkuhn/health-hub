import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { resizePhotoForUpload } from '../../core/helpers/image-resize.helper';
import { currentMeasurementSlot } from '../../core/helpers/measurement-slot.helper';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import {
  Arm,
  BloodPressureReading,
  BloodPressureSummary,
  LabResult,
  MeasurementSlot,
  RecognizedValues,
} from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { BloodPressureService } from '../../core/services/blood-pressure.service';
import { LabResultsService } from '../../core/services/lab-results.service';
import { BloodPressureSummaryCard } from '../../shared/components/blood-pressure-summary/blood-pressure-summary';
import { BodyWeightEntry } from '../../shared/components/body-weight-entry/body-weight-entry';

type CaptureStep = 'idle' | 'recognizing' | 'confirming';

interface ReadingDraft {
  slot: MeasurementSlot;
  arm: Arm;
  systolic: number | null;
  diastolic: number | null;
  pulse: number | null;
  followsProtocol: boolean;
}

const ARM_STORAGE_KEY = 'healthhub.arm';
const DEFAULT_ARM: Arm = 'left';

@Component({
  selector: 'app-blood-pressure',
  imports: [FormsModule, RouterLink, TranslatePipe, BloodPressureSummaryCard, BodyWeightEntry],
  templateUrl: './blood-pressure.html',
  styleUrl: './blood-pressure.scss',
})
export class BloodPressure implements OnInit, OnDestroy {
  private readonly bloodPressureService = inject(BloodPressureService);
  private readonly labResultsService = inject(LabResultsService);
  protected readonly i18n = inject(I18nService);
  private readonly authService = inject(AuthService);
  /** Members type their values; the photo recognition is the operator's alone. */
  protected readonly canTakePhoto = computed(() => this.authService.currentUser()?.canRecognizePhotos === true);

  protected readonly slots: MeasurementSlot[] = ['morning', 'evening', 'other'];
  protected readonly arms: Arm[] = ['left', 'right'];

  protected readonly step = signal<CaptureStep>('idle');
  protected readonly summary = signal<BloodPressureSummary | null>(null);
  protected readonly readings = signal<BloodPressureReading[]>([]);
  protected readonly latestLab = signal<LabResult | null>(null);
  protected readonly photoPreviewUrl = signal<string | null>(null);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly isSaving = signal(false);
  protected draft: ReadingDraft = this.createEmptyDraft();

  private photoFile: string | undefined;
  private recognizedValues: RecognizedValues | undefined;

  ngOnInit(): void {
    void this.loadReadings();
    void this.loadLatestLab();
  }

  private async loadLatestLab(): Promise<void> {
    this.latestLab.set(await this.labResultsService.getLatest().catch(() => null));
  }

  ngOnDestroy(): void {
    this.clearPhotoPreview();
  }

  protected startManualEntry(): void {
    this.resetCapture();
    this.step.set('confirming');
  }

  protected async handlePhotoSelected(event: Event): Promise<void> {
    const fileInput = event.target as HTMLInputElement;
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) {
      return;
    }
    this.resetCapture();
    this.photoPreviewUrl.set(URL.createObjectURL(file));
    this.step.set('recognizing');
    try {
      const result = await this.bloodPressureService.recognizePhoto(await resizePhotoForUpload(file));
      this.photoFile = result.photoFile;
      this.recognizedValues = result.recognizedValues;
      this.draft = { ...this.draft, ...result.recognizedValues };
    } catch (error) {
      // The photo is stored even when reading it fails; the values are typed in by hand.
      this.photoFile = (error as { error?: { photoFile?: string } }).error?.photoFile;
      this.errorMessage.set(this.i18n.translateApiError(error));
    }
    this.step.set('confirming');
  }

  protected selectSlot(slot: MeasurementSlot): void {
    this.draft = { ...this.draft, slot };
  }

  protected selectArm(arm: Arm): void {
    this.draft = { ...this.draft, arm };
  }

  protected async saveReading(): Promise<void> {
    const { systolic, diastolic, pulse, slot, arm, followsProtocol } = this.draft;
    if (systolic === null || diastolic === null) {
      this.errorMessage.set(this.i18n.translate('bloodPressure.invalidValues'));
      return;
    }
    this.isSaving.set(true);
    this.errorMessage.set(null);
    try {
      await this.bloodPressureService.saveReading({
        slot,
        arm,
        systolic,
        diastolic,
        pulse: pulse ?? undefined,
        photoFile: this.photoFile,
        recognizedValues: this.recognizedValues,
        followsProtocol,
      });
      this.rememberArm(arm);
      this.resetCapture();
      await this.loadReadings();
    } catch (error) {
      this.errorMessage.set(this.i18n.translateApiError(error));
    } finally {
      this.isSaving.set(false);
    }
  }

  protected cancelCapture(): void {
    this.resetCapture();
  }

  /** E.g. measured right after coffee: kept in the list, left out of the average. */
  protected async toggleFollowsProtocol(reading: BloodPressureReading): Promise<void> {
    await this.bloodPressureService.setFollowsProtocol(reading._id, !reading.followsProtocol);
    await this.loadReadings();
  }

  protected async deleteReading(reading: BloodPressureReading): Promise<void> {
    if (!confirm(this.i18n.translate('bloodPressure.confirmDelete'))) {
      return;
    }
    await this.bloodPressureService.deleteReading(reading._id);
    await this.loadReadings();
  }

  private async loadReadings(): Promise<void> {
    const [summary, readings] = await Promise.all([
      this.bloodPressureService.getSummary(),
      this.bloodPressureService.listReadings(),
    ]);
    this.summary.set(summary);
    this.readings.set(readings);
  }

  private resetCapture(): void {
    this.clearPhotoPreview();
    this.photoFile = undefined;
    this.recognizedValues = undefined;
    this.errorMessage.set(null);
    this.draft = this.createEmptyDraft();
    this.step.set('idle');
  }

  private clearPhotoPreview(): void {
    const previewUrl = this.photoPreviewUrl();
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    this.photoPreviewUrl.set(null);
  }

  private createEmptyDraft(): ReadingDraft {
    return {
      slot: currentMeasurementSlot(),
      arm: this.readRememberedArm(),
      systolic: null,
      diastolic: null,
      pulse: null,
      followsProtocol: true,
    };
  }

  /** ESH: always the same arm, so the last choice is the default. */
  private readRememberedArm(): Arm {
    const stored = localStorage.getItem(ARM_STORAGE_KEY);
    return stored === 'left' || stored === 'right' ? stored : DEFAULT_ARM;
  }

  private rememberArm(arm: Arm): void {
    localStorage.setItem(ARM_STORAGE_KEY, arm);
  }
}
