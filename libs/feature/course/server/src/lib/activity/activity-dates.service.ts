import { Injectable, Inject } from '@nestjs/common'
import { Activity, activityDateRangesFor, RestrictionConfig, RestrictionSubject } from '@platon/feature/course/common'
import { ActivityEntity } from './activity.entity'
import { CourseMemberService } from '../course-member/course-member.service'
import { IRequest } from '@platon/core/server'
import { CLS_REQ } from 'nestjs-cls'
import { User } from '@platon/core/common'

interface ActivityDateRange {
  start: Date | undefined
  end: Date | undefined
}

/** Dates invalides : l'activité est considérée comme fermée. */
const noAccess = (): ActivityDateRange => ({
  start: new Date('Invalid Date'),
  end: new Date('Invalid Date'),
})

/** Sujet vide pour une requête sans utilisateur. */
const NO_SUBJECT: RestrictionSubject = {
  userId: '',
  memberIds: new Set(),
  groupIds: new Set(),
}

@Injectable()
export class ActivityDatesService {
  constructor(
    @Inject(CLS_REQ)
    private readonly request: IRequest,
    private readonly courseMemberService: CourseMemberService
  ) {}

  /**
   * Récupère le sujet des restrictions pour l'utilisateur courant.
   */
  private async getRestrictionSubject(activity: ActivityEntity): Promise<RestrictionSubject> {
    const userId = this.request?.user?.id

    if (!userId || !Array.isArray(activity.restrictions) || !activity.restrictions.length) {
      return NO_SUBJECT
    }

    return this.courseMemberService.restrictionSubject(activity.courseId, userId)
  }

  /**
   * Convertit une date en Date valide.
   * Retourne undefined si la valeur est absente ou invalide.
   */
  private toDate(value: Date | string | null | undefined): Date | undefined {
    if (value === undefined || value === null) {
      return undefined
    }

    const date = value instanceof Date ? new Date(value) : new Date(value)

    return Number.isNaN(date.getTime()) ? undefined : date
  }

  /**
   * Récupère les dates de base de l'activité, sans restriction.
   */
  private getBaseDateRange(activity: Activity): ActivityDateRange {
    return {
      start: this.toDate(activity.openAt),
      end: this.toDate(activity.closeAt),
    }
  }

  /**
   * Récupère toutes les plages de dates accessibles à l'utilisateur.
   *
   * La logique de correspondance des restrictions et de sélection
   * des périodes est centralisée dans activityDateRangesFor.
   */
  async getActivityDateRangesForUser(
    activity: ActivityEntity,
    subject?: RestrictionSubject
  ): Promise<ActivityDateRange[]> {
    const restrictionSubject = subject ?? (await this.getRestrictionSubject(activity))

    const ranges = activityDateRangesFor(activity, restrictionSubject)

    return ranges.map((range) => ({
      start: this.toDate(range.openAt),
      end: this.toDate(range.closeAt),
    }))
  }

  /**
   * Vérifie si une plage de dates est actuellement ouverte.
   */
  private isDateRangeOpen(dateRange: ActivityDateRange, now: number): boolean {
    const start = dateRange.start?.getTime()
    const end = dateRange.end?.getTime()

    if (dateRange.start && !Number.isFinite(start)) {
      return false
    }

    if (dateRange.end && !Number.isFinite(end)) {
      return false
    }

    return (start === undefined || start <= now) && (end === undefined || end >= now)
  }

  /**
   * Vérifie si l'activité est ouverte pour l'utilisateur courant.
   *
   * L'utilisateur peut avoir accès à plusieurs périodes, notamment
   * lorsqu'il appartient à plusieurs groupes.
   */
  async isActivityOpenForUser(activity: ActivityEntity): Promise<boolean> {
    if (activity.ignoreRestrictions) {
      return true
    }

    const subject = await this.getRestrictionSubject(activity)
    const ranges = await this.getActivityDateRangesForUser(activity, subject)
    const now = Date.now()

    return ranges.some((range) => this.isDateRangeOpen(range, now))
  }

  /**
   * Met à jour les dates d'ouverture et de fermeture des activités
   * en fonction des restrictions de l'utilisateur.
   *
   * Choix des dates :
   * 1. Une plage actuellement ouverte.
   * 2. Sinon, la prochaine plage valide.
   * 3. Sinon, des dates invalides indiquant l'absence d'accès.
   */
  async updateActivitiesDates(activities: ActivityEntity[]): Promise<ActivityDateRange> {
    const globalDateRange: ActivityDateRange = {
      start: undefined,
      end: undefined,
    }

    /*
     * Cache des sujets par cours.
     * La promesse est mise en cache pour éviter plusieurs requêtes
     * simultanées pour le même cours.
     */
    const subjects = new Map<string, Promise<RestrictionSubject>>()

    const subjectOf = (activity: ActivityEntity): Promise<RestrictionSubject> => {
      const userId = this.request?.user?.id

      if (!userId || !Array.isArray(activity.restrictions) || !activity.restrictions.length) {
        return Promise.resolve(NO_SUBJECT)
      }

      if (!subjects.has(activity.courseId)) {
        subjects.set(activity.courseId, this.courseMemberService.restrictionSubject(activity.courseId, userId))
      }

      return subjects.get(activity.courseId) as Promise<RestrictionSubject>
    }

    const now = Date.now()

    for (const activity of activities) {
      if (activity.ignoreRestrictions) {
        continue
      }

      const subject = await subjectOf(activity)
      const ranges = await this.getActivityDateRangesForUser(activity, subject)

      /*
       * Première priorité : une plage actuellement ouverte.
       */
      const currentRange = ranges.find((range) => this.isDateRangeOpen(range, now))

      /*
       * Deuxième priorité : la prochaine plage valide.
       * On ignore les plages sans début, déjà commencées,
       * ou dont la fin est antérieure au début.
       */
      const nextRange = ranges
        .filter((range) => {
          const start = range.start?.getTime()
          const end = range.end?.getTime()

          return (
            start !== undefined &&
            Number.isFinite(start) &&
            start > now &&
            (end === undefined || (Number.isFinite(end) && end >= start))
          )
        })
        .sort((a, b) => (a.start?.getTime() ?? Infinity) - (b.start?.getTime() ?? Infinity))[0]

      const selectedRange = currentRange ?? nextRange ?? noAccess()

      activity.openAt = selectedRange.start
      activity.closeAt = selectedRange.end

      // Comportement historique : la plage globale correspond
      // à la dernière activité traitée.
      globalDateRange.start = selectedRange.start
      globalDateRange.end = selectedRange.end
    }

    return globalDateRange
  }

  /**
   * Rouvre ou ferme toutes les restrictions d'une activité.
   */
  async reopenOrCloseAllRestrictions(activity: Activity, isOpen: boolean): Promise<void> {
    if (!activity.restrictions?.length) {
      return
    }

    activity.restrictions.forEach((restrictionList) => {
      restrictionList.restriction.forEach((restriction) => {
        if (restriction.type === 'DateRange') {
          const config = restriction.config as RestrictionConfig['DateRange']

          if (isOpen) {
            config.end = undefined
          } else {
            config.end = new Date()

            if (config.start && new Date(config.start).getTime() > config.end.getTime()) {
              config.start = undefined
            }
          }
        }
      })
    })

    /*
     * Si on rouvre et qu'il n'y a aucune période Others,
     * ajouter une période par défaut.
     */
    if (isOpen) {
      const hasAccessiblePeriod = activity.restrictions.some((restrictionList) =>
        restrictionList.restriction.some((restriction) => restriction.type === 'Others')
      )

      if (!hasAccessiblePeriod) {
        this.addDefaultOthersPeriod(activity)
      }
    }
  }

  /**
   * Ajoute une période Others par défaut pour donner accès à tous.
   */
  private addDefaultOthersPeriod(activity: Activity): void {
    if (activity?.restrictions) {
      activity.restrictions.push({
        restriction: [
          {
            type: 'DateRange',
            config: {
              start: undefined,
              end: undefined,
            },
          },
          {
            type: 'Others',
            config: {
              enabled: true,
            },
          },
        ],
      })
    }
  }
}
